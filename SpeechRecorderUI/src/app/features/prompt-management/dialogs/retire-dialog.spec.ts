import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';

import { RetireDialog } from './retire-dialog';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('RetireDialog', () => {
  let fixture: ComponentFixture<RetireDialog>;
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [RetireDialog],
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: { title: 'Retire prompt #1', description: 'Why?' } },
        { provide: MatDialogRef, useValue: { close } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(RetireDialog);
    await fixture.whenStable();
  });

  function submit(): void {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
  }

  it('needs a reason', async () => {
    submit();
    await settle();
    expect(close).not.toHaveBeenCalled();
  });

  it('closes with the trimmed reason', async () => {
    fixture.componentInstance['model'].set({ reason: '  Off topic ' });
    submit();
    await settle();
    expect(close).toHaveBeenCalledWith('Off topic');
  });
});
