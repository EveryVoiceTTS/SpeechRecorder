import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';

import { createManagedPrompt } from '../../../../testing/managed-prompt.fixture';
import { ManagedPrompt } from '../../../core/models/prompt';
import { PromptAdminService } from '../../../core/services/prompt-admin';
import { EditPromptDialog } from './edit-prompt-dialog';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('EditPromptDialog', () => {
  let fixture: ComponentFixture<EditPromptDialog>;
  let editPrompt: ReturnType<typeof vi.fn>;
  let close: ReturnType<typeof vi.fn>;

  async function open(prompt: ManagedPrompt): Promise<void> {
    editPrompt = vi.fn(async () => ({ id: 9, replaced: true }));
    close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [EditPromptDialog],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            prompt,
            options: {
              languages: [{ id: 'crk', displayName: 'Plains Cree' }],
              datasets: [{ id: 'animals', displayName: 'Animals' }],
              categories: [],
            },
          },
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: PromptAdminService, useValue: { editPrompt } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(EditPromptDialog);
    await fixture.whenStable();
  }

  async function changeText(text: string): Promise<void> {
    fixture.componentInstance['model'].update((model) => ({ ...model, text }));
    await fixture.whenStable();
  }

  it('warns that changing a recorded prompt creates a new version', async () => {
    await open(createManagedPrompt({ clipCount: 3, skipCount: 1 }));
    expect(fixture.nativeElement.textContent).not.toContain('create a new version');

    await changeText('The dog runs fast.');

    expect(fixture.nativeElement.textContent).toContain(
      'recorded 3 times and skipped once, so saving the new text will retire it',
    );
  });

  it('does not warn when the prompt has never been used', async () => {
    await open(createManagedPrompt());
    await changeText('The dog runs fast.');
    expect(fixture.nativeElement.textContent).not.toContain('create a new version');
  });

  it('saves the edit and closes with the result', async () => {
    await open(createManagedPrompt({ clipCount: 1 }));
    await changeText('  The dog runs fast. ');

    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
    await settle();

    expect(editPrompt).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ text: 'The dog runs fast.' }),
    );
    expect(close).toHaveBeenCalledWith({ id: 9, replaced: true });
  });
});
