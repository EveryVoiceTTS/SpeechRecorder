import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { PromptService } from '../../core/services/prompt';
import { PromptAdminService } from '../../core/services/prompt-admin';
import { PromptImportService } from '../../core/services/prompt-import';
import { PromptManagementPage } from './prompt-management-page';

/** Lets pending promise callbacks run. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('PromptManagementPage', () => {
  let fixture: ComponentFixture<PromptManagementPage>;

  async function createPage(available: boolean): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [PromptManagementPage],
      providers: [
        provideRouter([]),
        {
          provide: PromptAdminService,
          useValue: {
            available,
            listPrompts: async () => ({ prompts: [], total: 0 }),
            listDatasets: async () => [],
          },
        },
        { provide: PromptImportService, useValue: { available } },
        {
          provide: PromptService,
          useValue: {
            filterOptions: async () => ({ languages: [], datasets: [], categories: [] }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PromptManagementPage);
    await settle();
    await fixture.whenStable();
  }

  it('explains that managing prompts needs Supabase', async () => {
    await createPage(false);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Managing prompts needs a Supabase project',
    );
  });

  it('offers all-prompts, datasets, and upload tabs', async () => {
    await createPage(true);
    const tabs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[role="tab"]'),
      (tab) => tab.textContent?.trim(),
    );
    expect(tabs).toEqual(['All prompts', 'Datasets', 'Upload prompts']);
  });
});
