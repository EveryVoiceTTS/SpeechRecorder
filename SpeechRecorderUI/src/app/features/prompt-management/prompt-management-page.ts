import { Component, inject, signal, viewChild } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import { ActivatedRoute, Router } from '@angular/router';

import { PromptFilterOptions } from '../../core/models/prompt';
import { PromptService } from '../../core/services/prompt';
import { PromptAdminService } from '../../core/services/prompt-admin';
import { DatasetTable } from './dataset-table/dataset-table';
import { PromptTable } from './prompt-table/prompt-table';
import { PromptUploadForm } from './prompt-upload/prompt-upload';
import { NeedsSupabase } from '../../shared/needs-supabase/needs-supabase';

/** The page's tabs, in order, as they appear in the address (`?tab=datasets`). */
const TABS = ['prompts', 'datasets', 'upload'] as const;

/**
 * The coordinator's Prompts page: browse and edit existing prompts, manage
 * whole datasets, or upload new prompts (PRD 5.2 Option A, 6.2).
 */
@Component({
  selector: 'app-prompt-management-page',
  imports: [
    NeedsSupabase,
    DatasetTable,
    MatCardModule,
    MatTabsModule,
    PromptTable,
    PromptUploadForm,
  ],
  templateUrl: './prompt-management-page.html',
  styleUrl: './prompt-management-page.scss',
})
export class PromptManagementPage {
  private readonly promptService = inject(PromptService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly promptTable = viewChild(PromptTable);
  private readonly datasetTable = viewChild(DatasetTable);

  protected readonly available = inject(PromptAdminService).available;
  protected readonly options = signal<PromptFilterOptions | null>(null);
  protected readonly loadError = signal<string | null>(null);

  /** The open tab, kept in the address so reloading or sharing a link keeps it. */
  protected readonly tabIndex = signal(
    Math.max(
      0,
      TABS.findIndex((tab) => tab === this.route.snapshot.queryParamMap.get('tab')),
    ),
  );

  constructor() {
    if (this.available) {
      void this.loadOptions();
    }
  }

  protected selectTab(index: number): void {
    this.tabIndex.set(index);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: index === 0 ? null : TABS[index] },
      replaceUrl: true,
    });
  }

  /** From the Datasets tab: list one dataset's prompts on the first tab. */
  protected showDatasetPrompts(datasetId: string): void {
    this.promptTable()?.showDataset(datasetId);
    this.selectTab(0);
  }

  /** New prompts may come with a new language, dataset, or category. */
  protected async onUploaded(): Promise<void> {
    await this.loadOptions();
    this.promptTable()?.refresh();
    this.datasetTable()?.refresh();
  }

  /** Dataset changes can rename datasets and move prompts between languages and categories. */
  protected async onDatasetsChanged(): Promise<void> {
    await this.loadOptions();
    this.promptTable()?.refresh();
  }

  private async loadOptions(): Promise<void> {
    try {
      this.options.set(await this.promptService.filterOptions());
      this.loadError.set(null);
    } catch (error) {
      this.loadError.set(error instanceof Error ? error.message : String(error));
    }
  }
}
