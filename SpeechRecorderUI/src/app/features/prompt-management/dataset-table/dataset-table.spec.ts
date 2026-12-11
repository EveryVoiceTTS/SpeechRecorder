import { ComponentFixture, TestBed } from '@angular/core/testing';

import { createDatasetSummary } from '../../../../testing/dataset-summary.fixture';
import { PromptAdminService } from '../../../core/services/prompt-admin';
import { DatasetTable } from './dataset-table';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('DatasetTable', () => {
  let fixture: ComponentFixture<DatasetTable>;

  beforeEach(async () => {
    const datasets = [
      createDatasetSummary(),
      createDatasetSummary({
        id: 'old',
        name: null,
        retiredAt: new Date(),
        retiredReason: 'Old wording',
      }),
    ];
    await TestBed.configureTestingModule({
      imports: [DatasetTable],
      providers: [
        { provide: PromptAdminService, useValue: { listDatasets: async () => datasets } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DatasetTable);
    fixture.componentRef.setInput('options', {
      languages: [{ id: 'crk', displayName: 'Plains Cree' }],
      datasets: [],
      categories: [{ id: 'nature', displayName: 'Nature' }],
    });
    await settle();
    await fixture.whenStable();
  });

  it('lists datasets with their languages, categories, and status', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Animals');
    expect(text).toContain('Plains Cree');
    expect(text).toContain('Nature');
    expect(text).not.toContain('No category');
    expect(text).toContain('Old wording');
  });

  it("asks to show a dataset's prompts from its prompt count", () => {
    const shown: string[] = [];
    fixture.componentInstance.showPrompts.subscribe((id) => shown.push(id));

    (fixture.nativeElement.querySelector('.dataset-table__prompts') as HTMLButtonElement).click();

    expect(shown).toEqual(['animals']);
  });

  it('shows bulk actions once a dataset is selected', async () => {
    (
      fixture.nativeElement.querySelectorAll('td mat-checkbox input')[0] as HTMLInputElement
    ).click();
    await fixture.whenStable();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('1 selected');
    expect(text).toContain('Make active');
  });
});
