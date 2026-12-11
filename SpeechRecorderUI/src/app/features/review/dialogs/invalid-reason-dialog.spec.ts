import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';

import { createReviewableClip } from '../../../../testing/reviewable-clip.fixture';
import { ReviewableClip } from '../../../core/models/review';
import { InvalidReasonDialog, InvalidReasonDialogData } from './invalid-reason-dialog';

describe('InvalidReasonDialog', () => {
  let fixture: ComponentFixture<InvalidReasonDialog>;
  let close: ReturnType<typeof vi.fn>;

  async function open(
    reasons: string[],
    allowOther = true,
    clip: ReviewableClip = createReviewableClip(),
  ): Promise<void> {
    close = vi.fn();
    const data: InvalidReasonDialogData = { clip, reasons, allowOther };
    await TestBed.configureTestingModule({
      imports: [InvalidReasonDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(InvalidReasonDialog);
    await fixture.whenStable();
  }

  const element = () => fixture.nativeElement as HTMLElement;
  const radios = () =>
    Array.from(element().querySelectorAll('mat-radio-button')).map((r) => r.textContent?.trim());
  const textBox = () => element().querySelector('input[type="text"]') as HTMLInputElement | null;
  const button = (label: string) =>
    Array.from(element().querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === label,
    ) as HTMLButtonElement;

  it('offers only a text box when the config lists no reasons', async () => {
    await open([]);
    expect(radios()).toEqual([]);
    expect(textBox()).not.toBeNull();
  });

  it('offers the configured reasons, plus Other', async () => {
    await open(['Background noise', 'Cut off at the end']);
    expect(radios()).toEqual(['Background noise', 'Cut off at the end', 'Other']);
    expect(textBox()).toBeNull();
  });

  it('leaves out Other when the config turns it off', async () => {
    await open(['Background noise'], false);
    expect(radios()).toEqual(['Background noise']);
  });

  it('closes with the chosen reason', async () => {
    await open(['Background noise']);
    (element().querySelector('mat-radio-button input') as HTMLInputElement).click();
    button('Mark invalid').click();
    expect(close).toHaveBeenCalledWith({ reason: 'Background noise' });
  });

  it('closes with no reason when none is chosen', async () => {
    await open(['Background noise']);
    button('Mark invalid').click();
    expect(close).toHaveBeenCalledWith({ reason: '' });
  });

  it("opens with an invalid clip's own reason under Other", async () => {
    await open(
      ['Background noise'],
      true,
      createReviewableClip({ status: 'invalid', reason: 'A dog barks' }),
    );
    expect(textBox()?.value).toBe('A dog barks');
  });

  it('keeps a reason no longer in the config as a choice when Other is off', async () => {
    await open(
      ['Background noise'],
      false,
      createReviewableClip({ status: 'invalid', reason: 'Noisy' }),
    );
    expect(radios()).toEqual(['Background noise', 'Noisy']);
    button('Mark invalid').click();
    expect(close).toHaveBeenCalledWith({ reason: 'Noisy' });
  });

  it('closes with nothing on Cancel', async () => {
    await open([]);
    button('Cancel').click();
    expect(close).toHaveBeenCalledWith();
  });
});
