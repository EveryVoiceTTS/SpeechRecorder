import { Component, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';

import { ExportOptions, ExportResult, ReviewStatusFilter } from '../../core/models/export';
import { PromptService } from '../../core/services/prompt';
import { ReviewService } from '../../core/services/review';
import { STORAGE_ADAPTOR } from '../../core/storage/storage-adaptor.token';
import { NeedsSupabase } from '../../shared/needs-supabase/needs-supabase';

/**
 * Lets coordinators export clips (PRD 5.4 Option A, 6.5; decided 2026-12-02).
 * An export is metadata only -- EveryVoice `metadata.psv`, `clips.json` and a
 * README -- written to `exports/<time>/` in the community's storage by the
 * storage broker. It points at the audio already in `recordings/`.
 *
 * Valid clips are always included, with their corrected text where a reviewer
 * gave one; unreviewed and invalid clips can be added. Languages, datasets and
 * speakers narrow it down; none chosen means all.
 *
 * TODO: list earlier exports.
 */
@Component({
  selector: 'app-export-page',
  imports: [
    NeedsSupabase,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  templateUrl: './export-page.html',
  styleUrl: './export-page.scss',
})
export class ExportPage {
  private readonly storage = inject(STORAGE_ADAPTOR);
  private readonly promptService = inject(PromptService);
  private readonly reviewService = inject(ReviewService);

  /** With Supabase, storage goes through the broker, which can export. */
  protected readonly available = this.reviewService.available;

  protected readonly languageIds = signal<string[]>([]);
  protected readonly datasetIds = signal<string[]>([]);
  protected readonly speakerIds = signal<string[]>([]);
  protected readonly includeUnreviewed = signal(false);
  protected readonly includeInvalid = signal(false);

  protected readonly exporting = signal(false);
  protected readonly result = signal<ExportResult | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly options = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.promptService.filterOptions(),
  });
  protected readonly speakers = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.reviewService.speakers(),
    defaultValue: [],
  });

  protected async createExport(): Promise<void> {
    const statuses: ReviewStatusFilter[] = ['valid'];
    if (this.includeUnreviewed()) statuses.push('unreviewed');
    if (this.includeInvalid()) statuses.push('invalid');
    const options: ExportOptions = {
      statuses,
      languageIds: this.languageIds(),
      datasetIds: this.datasetIds(),
      speakerIds: this.speakerIds(),
    };

    this.exporting.set(true);
    this.result.set(null);
    this.error.set(null);
    try {
      this.result.set(await this.storage.exportDataset!(options));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.exporting.set(false);
    }
  }
}
