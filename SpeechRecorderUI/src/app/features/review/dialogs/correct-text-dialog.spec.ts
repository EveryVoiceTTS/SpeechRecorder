import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';

import { createReviewableClip } from '../../../../testing/reviewable-clip.fixture';
import { CorrectTextDialog } from './correct-text-dialog';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('CorrectTextDialog', () => {
  let fixture: ComponentFixture<CorrectTextDialog>;
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [CorrectTextDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { clip: createReviewableClip() } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CorrectTextDialog);
    await fixture.whenStable();
  });

  function submit(): void {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
  }

  it('starts with the text the speaker was shown', () => {
    expect((fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement).value).toBe(
      'The dog runs.',
    );
  });

  it('closes with the trimmed correction', async () => {
    fixture.componentInstance['model'].set({ text: '  The dog ran. ' });
    submit();
    await settle();
    expect(close).toHaveBeenCalledWith('The dog ran.');
  });

  it('needs some text', async () => {
    fixture.componentInstance['model'].set({ text: '' });
    submit();
    await settle();
    expect(close).not.toHaveBeenCalled();
  });
});
