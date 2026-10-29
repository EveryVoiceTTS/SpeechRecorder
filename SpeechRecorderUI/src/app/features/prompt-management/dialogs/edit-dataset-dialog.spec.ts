import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { vi } from 'vitest';

import { createDatasetSummary } from '../../../../testing/dataset-summary.fixture';
import { PromptAdminService } from '../../../core/services/prompt-admin';
import { CREATE_NEW } from '../reference-ids';
import { EditDatasetDialog } from './edit-dataset-dialog';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('EditDatasetDialog', () => {
  let fixture: ComponentFixture<EditDatasetDialog>;
  let updateDataset: ReturnType<typeof vi.fn>;
  let close: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    updateDataset = vi.fn(async () => undefined);
    close = vi.fn();
    await TestBed.configureTestingModule({
      imports: [EditDatasetDialog],
      providers: [
        {
          provide: MAT_DIALOG_DATA,
          useValue: {
            dataset: createDatasetSummary({ languageIds: ['crk', 'oji'] }),
            options: {
              languages: [
                { id: 'crk', displayName: 'Plains Cree' },
                { id: 'oji', displayName: 'Ojibwe' },
              ],
              datasets: [{ id: 'animals', displayName: 'Animals' }],
              categories: [{ id: 'nature', displayName: 'Nature' }],
            },
          },
        },
        { provide: MatDialogRef, useValue: { close } },
        { provide: PromptAdminService, useValue: { updateDataset } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(EditDatasetDialog);
    await fixture.whenStable();
  });

  function submit(): void {
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(
      new Event('submit'),
    );
  }

  it('lists each language and category the dataset uses', () => {
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Plains Cree (crk)');
    expect(text).toContain('Ojibwe (oji)');
    expect(text).toContain('Nature (nature)');
    expect(text).toContain('No category');
  });

  it('saves renames, swaps, and new categories for this dataset only', async () => {
    fixture.componentInstance['model'].update((model) => ({
      ...model,
      name: ' Animal words ',
      languages: [
        { ...model.languages[0], choice: 'oji' },
        { ...model.languages[1], choice: 'crk' },
      ],
      categories: [
        {
          ...model.categories[0],
          choice: CREATE_NEW,
          newId: 'animal-nature',
          newName: 'Nature (animals)',
        },
        { ...model.categories[1], choice: 'nature' },
      ],
    }));

    submit();
    await settle();

    expect(updateDataset).toHaveBeenCalledWith('animals', {
      name: 'Animal words',
      source: 'animals.tsv',
      languageMap: { crk: 'oji', oji: 'crk' },
      categoryMap: { nature: 'animal-nature', '': 'nature' },
      newLanguages: [],
      newCategories: [{ id: 'animal-nature', displayName: 'Nature (animals)' }],
    });
    expect(close).toHaveBeenCalledWith(true);
  });

  it('needs an id and name for a new language', async () => {
    fixture.componentInstance['model'].update((model) => ({
      ...model,
      languages: [{ ...model.languages[0], choice: CREATE_NEW }, model.languages[1]],
    }));

    submit();
    await settle();

    expect(updateDataset).not.toHaveBeenCalled();
  });
});
