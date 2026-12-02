import { Component, inject, signal, viewChild } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';

import { PromptFilterOptions } from '../../core/models/prompt';
import { PromptService } from '../../core/services/prompt';
import { PromptAdminService } from '../../core/services/prompt-admin';
import { DatasetTable } from './dataset-table/dataset-table';
import { PromptTable } from './prompt-table/prompt-table';
import { PromptUploadForm } from './prompt-upload/prompt-upload';
import { NeedsSupabase } from '../../shared/needs-supabase/needs-supabase';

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
  private readonly promptTable = viewChild(PromptTable);
  private readonly datasetTable = viewChild(DatasetTable);

  protected readonly available = inject(PromptAdminService).available;
  protected readonly options = signal<PromptFilterOptions | null>(null);
  protected readonly loadError = signal<string | null>(null);

  constructor() {
    if (this.available) {
      void this.loadOptions();
    }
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
