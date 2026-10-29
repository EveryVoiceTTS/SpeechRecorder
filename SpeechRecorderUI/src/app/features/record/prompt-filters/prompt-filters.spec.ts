import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PromptFilters } from './prompt-filters';

describe('PromptFilters', () => {
  let fixture: ComponentFixture<PromptFilters>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PromptFilters],
    }).compileComponents();

    fixture = TestBed.createComponent(PromptFilters);
    fixture.componentRef.setInput('options', {
      languages: [{ id: 'xyz', displayName: 'Test language' }],
      datasets: [{ id: 'dataset-alpha', displayName: 'Dataset alpha' }],
      categories: [],
    });
    fixture.componentRef.setInput('filter', {
      languageId: 'xyz',
      datasetId: null,
      categoryId: null,
      randomized: true,
    });
  });

  it('hides the category filter when there are no categories', async () => {
    await fixture.whenStable();
    const labels = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(labels).toContain('Language');
    expect(labels).not.toContain('Category');
  });

  it('explains why filters are locked', async () => {
    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Submit this batch to change these filters.',
    );
  });
});
