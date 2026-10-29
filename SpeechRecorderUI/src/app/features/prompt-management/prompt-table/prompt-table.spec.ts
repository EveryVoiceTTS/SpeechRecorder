import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { createManagedPrompt } from '../../../../testing/managed-prompt.fixture';
import { PromptAdminService } from '../../../core/services/prompt-admin';
import { PromptTable } from './prompt-table';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('PromptTable', () => {
  let fixture: ComponentFixture<PromptTable>;
  let setRetired: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    const prompts = [
      createManagedPrompt({ id: 2, text: 'The cat sleeps.', skipCount: 1, suggestionCount: 1 }),
      createManagedPrompt({ id: 1, text: 'The dog runs.', retiredAt: new Date(), replacedById: 2 }),
    ];
    setRetired = vi.fn(async (ids: number[]) => ids.length);
    await TestBed.configureTestingModule({
      imports: [PromptTable],
      providers: [
        {
          provide: PromptAdminService,
          useValue: { listPrompts: async () => ({ prompts, total: prompts.length }), setRetired },
        },
        // Every dialog closes straight away with a reason.
        { provide: MatDialog, useValue: { open: () => ({ afterClosed: () => of('Off topic') }) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PromptTable);
    fixture.componentRef.setInput('options', {
      languages: [{ id: 'crk', displayName: 'Plains Cree' }],
      datasets: [{ id: 'animals', displayName: 'Animals' }],
      categories: [],
    });
    await settle();
    await fixture.whenStable();
  });

  it('lists prompts with their metadata and usage', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('The cat sleeps.');
    expect(text).toContain('Plains Cree');
    expect(text).toContain('1 suggestion');
  });

  it('shows which prompt replaced an edited one, instead of an Active toggle', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Replaced by #2');
    expect(fixture.nativeElement.querySelectorAll('mat-slide-toggle').length).toBe(1);
  });

  it('shows bulk actions once a prompt is selected', async () => {
    const rowCheckbox = fixture.nativeElement.querySelectorAll(
      'td mat-checkbox input',
    )[0] as HTMLInputElement;
    rowCheckbox.click();
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('1 selected');
  });

  async function selectAll(): Promise<void> {
    (fixture.nativeElement.querySelector('th mat-checkbox input') as HTMLInputElement).click();
    await fixture.whenStable();
  }

  function clickButton(label: string): void {
    const button = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.trim() === label);
    button!.click();
  }

  it('retires the selected prompts with one reason', async () => {
    await selectAll();

    clickButton('Retire');
    await settle();

    expect(setRetired).toHaveBeenCalledWith([2, 1], true, 'Off topic');
  });

  it('makes the selected prompts active without asking for a reason', async () => {
    await selectAll();

    clickButton('Make active');
    await settle();

    expect(setRetired).toHaveBeenCalledWith([2, 1], false, null);
  });
});
