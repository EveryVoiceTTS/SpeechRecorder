import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';

import { SkipPromptDialog, SkipPromptDialogData } from './skip-prompt-dialog';

describe('SkipPromptDialog', () => {
  let fixture: ComponentFixture<SkipPromptDialog>;
  let close: ReturnType<typeof vi.fn>;

  async function render(reasons: string[], allowOther = true): Promise<HTMLElement> {
    close = vi.fn();
    TestBed.configureTestingModule({
      imports: [SkipPromptDialog],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: { reasons, allowOther } satisfies SkipPromptDialogData,
        },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    fixture = TestBed.createComponent(SkipPromptDialog);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  async function click(element: HTMLElement, label: string): Promise<void> {
    Array.from(element.querySelectorAll('button'))
      .find((b) => b.textContent?.trim() === label)!
      .click();
    await fixture.whenStable();
  }

  async function choose(element: HTMLElement, label: string): Promise<void> {
    Array.from(element.querySelectorAll('mat-radio-button'))
      .find((r) => r.textContent?.trim() === label)!
      .querySelector('input')!
      .click();
    await fixture.whenStable();
  }

  async function type(element: HTMLElement, text: string): Promise<void> {
    const input = element.querySelector('input[matInput]') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  it('asks for a typed reason when the config lists none', async () => {
    const element = await render([]);
    expect(element.querySelector('mat-radio-group')).toBeNull();

    await type(element, '  Too long  ');
    await click(element, 'Skip prompt');
    expect(close).toHaveBeenCalledWith('Too long');
  });

  it('offers the listed reasons', async () => {
    const element = await render(['Has a mistake', 'Hard to say']);
    expect(element.querySelector('input[matInput]')).toBeNull(); // until "Other"

    await choose(element, 'Hard to say');
    await click(element, 'Skip prompt');
    expect(close).toHaveBeenCalledWith('Hard to say');
  });

  it('takes a typed reason for "Other"', async () => {
    const element = await render(['Has a mistake']);
    await choose(element, 'Other');
    await type(element, 'Rude word');
    await click(element, 'Skip prompt');
    expect(close).toHaveBeenCalledWith('Rude word');
  });

  it('leaves out "Other" when the config turns it off', async () => {
    const element = await render(['Has a mistake'], false);
    const options = Array.from(element.querySelectorAll('mat-radio-button')).map((r) =>
      r.textContent?.trim(),
    );
    expect(options).toEqual(['Has a mistake']);
  });

  it('closes with no result on Cancel, so nothing is skipped', async () => {
    const element = await render(['Has a mistake']);
    await choose(element, 'Has a mistake');
    await click(element, 'Cancel');
    expect(close).toHaveBeenCalledWith();
  });

  it('skips without a reason if none is chosen', async () => {
    const element = await render(['Has a mistake']);
    await click(element, 'Skip prompt');
    expect(close).toHaveBeenCalledWith('');
  });
});
