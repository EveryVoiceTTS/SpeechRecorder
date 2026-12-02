import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { createReviewableClip } from '../../../testing/reviewable-clip.fixture';
import { PromptService } from '../../core/services/prompt';
import { ReviewService } from '../../core/services/review';
import { STORAGE_ADAPTOR } from '../../core/storage/storage-adaptor.token';
import { ReviewPage } from './review-page';
import { RecordingNotFoundError, StorageAdaptor } from '@speech-recorder/storage-adaptor';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('ReviewPage', () => {
  let fixture: ComponentFixture<ReviewPage>;
  let review: ReturnType<typeof vi.fn>;
  let dialogResult: unknown;
  let storage: Partial<StorageAdaptor> = {};

  async function createPage(available = true): Promise<void> {
    review = vi.fn(async () => undefined);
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
              datasets: [],
              categories: [],
            }),
          },
        },
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of(dialogResult) }) } },
        { provide: STORAGE_ADAPTOR, useValue: storage },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ReviewPage);
    await settle();
    await fixture.whenStable();
  }

  function clickInRow(row: number, label: string): void {
    const rows = fixture.nativeElement.querySelectorAll('tr.mat-mdc-row');
    const button = Array.from(
      rows[row].querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.querySelector('.mdc-button__label')?.textContent?.trim() === label);
    button!.click();
  }

  it('explains that reviewing needs Supabase', async () => {
    await createPage(false);
    expect(fixture.nativeElement.textContent).toContain('Reviewing clips needs a Supabase project');
  });

  it('lists clips with their prompt, speaker, language, and reviewer', async () => {
    await createPage();
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('#7');
    expect(text).toContain('The dog runs.');
    expect(text).toContain('The prompt now reads: "The cat sleeps."');
    expect(text).toContain('Mary Speaker');
    expect(text).toContain('Plains Cree');
    expect(text).toContain('by Rita Reviewer');
  });

  it("shows each clip's current decision as the pressed button", async () => {
    await createPage();
    const pressed = (row: number) =>
      Array.from(
        fixture.nativeElement
          .querySelectorAll('tr.mat-mdc-row')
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
});
