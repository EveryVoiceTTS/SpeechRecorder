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

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('sums up the chosen filters on one line', async () => {
    await fixture.whenStable();
    expect(text()).toContain('Test language, any dataset, random order');
    expect(text()).not.toContain('Category');
  });

  it('opens the full form with "Change filters"', async () => {
    await fixture.whenStable();
    (fixture.nativeElement as HTMLElement).querySelector('button')!.click();
    await fixture.whenStable();

    expect(text()).toContain('Language');
    expect(text()).toContain('Hide filters');
  });

  it('locks the filters, keeping the form closed', async () => {
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();

    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(text()).toContain('lock');
    button.click();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('mat-select')).toBeNull();
  });
});
