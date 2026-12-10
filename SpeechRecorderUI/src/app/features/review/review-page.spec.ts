import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { createReviewableClip } from '../../../testing/reviewable-clip.fixture';
import { ConfigService } from '../../core/services/config';
import { PromptService } from '../../core/services/prompt';
import { ReviewService } from '../../core/services/review';
import { STORAGE_ADAPTOR } from '../../core/storage/storage-adaptor.token';
import { ReviewPage } from './review-page';
import { RecordingNotFoundError, StorageAdaptor } from '@speech-recorder/storage-adaptor';

/** The clips' own rows, not the waveform rows under them. */
const CLIP_ROWS = 'tr.mat-mdc-row:not(.review-page__details-row)';

/** The community config's review settings, as the invalid-reason dialog gets them. */
const reviewConfig = { invalidReasons: ['Background noise'], allowOtherInvalidReason: true };

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('ReviewPage', () => {
  let fixture: ComponentFixture<ReviewPage>;
  let review: ReturnType<typeof vi.fn>;
  let dialogResult: unknown;
  let openDialog: ReturnType<typeof vi.fn>;
  let storage: Partial<StorageAdaptor> = {};

  async function createPage(available = true): Promise<void> {
    review = vi.fn(async () => undefined);
    openDialog = vi.fn(() => ({ afterClosed: () => of(dialogResult) }));
    const clips = [
      createReviewableClip(),
      createReviewableClip({
        clipId: 'clip-2',
        promptId: 8,
        textRecorded: 'Teh cat sleeps.',
        promptText: 'The cat sleeps.',
        status: 'valid',
        reviewedAt: new Date('2026-10-29T13:00:00Z'),
        reviewerName: 'Rita Reviewer',
      }),
    ];
    await TestBed.configureTestingModule({
      imports: [ReviewPage],
      providers: [
        {
          provide: ReviewService,
          useValue: {
            available,
            listClips: async () => ({ clips, total: 2 }),
            speakers: async () => [{ id: 'speaker-1', displayName: 'Mary Speaker' }],
            review,
          },
        },
        {
          provide: PromptService,
          useValue: {
            filterOptions: async () => ({
              languages: [{ id: 'crk', displayName: 'Plains Cree' }],
              datasets: [{ id: 'animals', displayName: 'Animal sentences' }],
              categories: [],
            }),
          },
        },
        {
          provide: MatDialog,
          useValue: { openDialogs: [], open: openDialog },
        },
        { provide: ConfigService, useValue: { getConfig: () => ({ review: reviewConfig }) } },
        { provide: STORAGE_ADAPTOR, useValue: storage },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ReviewPage);
    await settle();
    await fixture.whenStable();
  }

  function clickInRow(row: number, label: string): void {
    const rows = fixture.nativeElement.querySelectorAll(CLIP_ROWS);
    const button = Array.from(
      rows[row].querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.querySelector('.mdc-button__label')?.textContent?.trim() === label);
    button!.click();
  }

  it('explains that reviewing needs Supabase', async () => {
    await createPage(false);
    expect(fixture.nativeElement.textContent).toContain('Reviewing clips needs a Supabase project');
  });

  it('lists clips with their prompt, speaker, and reviewer', async () => {
    await createPage();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('The dog runs.');
    expect(text).toContain('The prompt now reads: "The cat sleeps."');
    expect(text).toContain('Mary Speaker');
    expect(text).toContain('Reviewed by Rita Reviewer');
    // The rest waits in the details row.
    expect(text).not.toContain('Plains Cree');
  });

  it("shows a clip's prompt number, language, and dataset in its details", async () => {
    storage = { getRecordingUrl: vi.fn(() => new Promise<string>(() => undefined)) };
    await createPage();
    clickInRow(0, 'Details');
    fixture.detectChanges();
    const details = fixture.nativeElement.querySelector('.review-page__details').textContent;
    expect(details).toContain('#7');
    expect(details).toContain('Plains Cree');
    expect(details).toContain('Animal sentences');
  });

  it("shows each clip's current decision as the pressed button", async () => {
    await createPage();
    const pressed = (row: number) =>
      Array.from(
        fixture.nativeElement
          .querySelectorAll(CLIP_ROWS)
          [row].querySelectorAll('.review-page__decision button') as NodeListOf<HTMLButtonElement>,
      ).map((b) => b.getAttribute('aria-pressed'));
    // Row 0 isn't reviewed yet; row 1 was marked valid.
    expect(pressed(0)).toEqual(['false', 'false']);
    expect(pressed(1)).toEqual(['true', 'false']);
  });

  it('marks a clip valid with one click', async () => {
    await createPage();
    clickInRow(0, 'Valid');
    await settle();
    expect(review).toHaveBeenCalledWith(createReviewableClip().clipId, {
      status: 'valid',
      reason: null,
      correctedText: null,
    });
  });

  it('marks a clip invalid with the reason from the dialog', async () => {
    dialogResult = { reason: 'Background noise' };
    await createPage();
    clickInRow(0, 'Invalid');
    await settle();
    expect(openDialog.mock.calls[0][1].data).toEqual({
      clip: createReviewableClip(),
      reasons: ['Background noise'],
      allowOther: true,
    });
    expect(review).toHaveBeenCalledWith(createReviewableClip().clipId, {
      status: 'invalid',
      reason: 'Background noise',
      correctedText: null,
    });
  });

  it('saves a correction as valid', async () => {
    dialogResult = 'The cat is sleeping.';
    await createPage();
    clickInRow(1, 'Correct text');
    await settle();
    expect(review).toHaveBeenCalledWith('clip-2', {
      status: 'valid',
      reason: null,
      correctedText: 'The cat is sleeping.',
    });
  });

  it("marks a clip invalid when its audio isn't in storage", async () => {
    storage = { getRecordingUrl: vi.fn().mockRejectedValue(new RecordingNotFoundError()) };
    await createPage();
    const play = fixture.nativeElement.querySelector(
      'tr.mat-mdc-row button[aria-label^="Play"]',
    ) as HTMLButtonElement;
    play.click();
    await settle();
    expect(review).toHaveBeenCalledWith(createReviewableClip().clipId, {
      status: 'invalid',
      reason: 'The audio file is missing from storage.',
      correctedText: null,
    });
  });

  describe('keyboard shortcuts', () => {
    const press = (key: string, target: EventTarget = document) =>
      target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    const currentRow = () =>
      Array.from(
        fixture.nativeElement.querySelectorAll(CLIP_ROWS) as NodeListOf<HTMLElement>,
      ).findIndex((row) => row.getAttribute('aria-current') === 'true');

    it('moves between clips with J and K', async () => {
      await createPage();
      expect(currentRow()).toBe(0);

      press('j');
      await fixture.whenStable();
      expect(currentRow()).toBe(1);

      press('j'); // already the last clip
      press('k');
      await fixture.whenStable();
      expect(currentRow()).toBe(0);
    });

    it('marks the current clip valid with V', async () => {
      await createPage();
      press('j');
      press('v');
      await settle();
      expect(review).toHaveBeenCalledWith('clip-2', {
        status: 'valid',
        reason: null,
        correctedText: null,
      });
    });

    it('ignores shortcuts while typing', async () => {
      await createPage();
      const search = fixture.nativeElement.querySelector('input') as HTMLInputElement;
      press('v', search);
      await settle();
      expect(review).not.toHaveBeenCalled();
    });

    it('opens and closes the current clip’s details and waveform with D', async () => {
      storage = { getRecordingUrl: vi.fn(() => new Promise<string>(() => undefined)) };
      await createPage();
      const openRows = () =>
        fixture.nativeElement.querySelectorAll('.review-page__details-row--open').length;

      // The download never finishes here, so redraw rather than wait for it.
      press('d');
      fixture.detectChanges();
      expect(openRows()).toBe(1);
      expect(storage.getRecordingUrl).toHaveBeenCalledWith(createReviewableClip().clipId);

      press('d');
      fixture.detectChanges();
      expect(openRows()).toBe(0);
    });
  });
});
