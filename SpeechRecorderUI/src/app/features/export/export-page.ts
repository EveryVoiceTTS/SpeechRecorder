import { Component, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';

import { startOfDay, startOfNextDay } from '../../core/dates';
import { ExportOptions, ExportResult, ReviewStatusFilter } from '../../core/models/export';
import { PromptService } from '../../core/services/prompt';
import { ReviewService } from '../../core/services/review';
import { STORAGE_ADAPTOR } from '../../core/storage/storage-adaptor.token';
import { downloadFilesAsZip } from './export-zip';
import { ZipDownload } from './zip-download/zip-download';
import { NeedsSupabase } from '../../shared/needs-supabase/needs-supabase';

/**
 * Lets coordinators export clips (PRD 5.4 Option A, 6.5; decided 2026-12-02).
 *
 * Every export writes its metadata -- EveryVoice `metadata.psv`, `clips.json`,
 * `people.json`, `export.json` (who made it) and a README -- to
 * `exports/<time>/` in the community's storage, through the storage broker.
 * That folder is the log of exports; it points at the audio in `recordings/`.
 * "Prepare zip" does the same and also plans a zip with the audio, which the
 * browser builds (see `export-zip.ts` and `ZipDownload`).
 *
 * Valid clips are always included, with their corrected text where a reviewer
 * gave one; unreviewed and invalid clips can be added. Languages, datasets,
 * speakers and the recording dates narrow it down; none chosen means all.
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
    MatDatepickerModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    ZipDownload,
  ],
  providers: [provideNativeDateAdapter()],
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
  protected readonly from = signal<Date | null>(null);
  protected readonly to = signal<Date | null>(null);
  /** Put a zip's audio in one `wavs/` folder instead of `recordings/<prompt id>/`. */
  protected readonly flatLayout = signal(false);

  protected readonly exporting = signal(false);
  protected readonly result = signal<ExportResult | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly downloadingMetadata = signal(false);
  protected readonly metadataError = signal<string | null>(null);

  protected readonly options = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.promptService.filterOptions(),
  });
  protected readonly speakers = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.reviewService.speakers(),
    defaultValue: [],
  });

  /** The zip's suggested file name, from the export's folder: `exports/<time>`. */
  protected zipName(folder: string, suffix = ''): string {
    return `speech-recorder-export-${folder.split('/').pop()}${suffix}.zip`;
  }

  /**
   * Downloads the export's metadata files, as saved in storage, in one zip.
   * Their links work for 10 minutes after the export.
   */
  protected async downloadMetadata(done: ExportResult): Promise<void> {
    this.downloadingMetadata.set(true);
    this.metadataError.set(null);
    try {
      await downloadFilesAsZip(done.files, this.zipName(done.folder, '-metadata'));
    } catch (error) {
      this.metadataError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.downloadingMetadata.set(false);
    }
  }

  /** Writes the export's metadata to storage and, with `withZip`, plans a zip. */
  protected async createExport(withZip: boolean): Promise<void> {
    const statuses: ReviewStatusFilter[] = ['valid'];
    if (this.includeUnreviewed()) statuses.push('unreviewed');
    if (this.includeInvalid()) statuses.push('invalid');
    const from = this.from();
    const to = this.to();
    const options: ExportOptions = {
      statuses,
      languageIds: this.languageIds(),
      datasetIds: this.datasetIds(),
      speakerIds: this.speakerIds(),
      recordedFrom: from ? startOfDay(from).toISOString() : undefined,
      recordedBefore: to ? startOfNextDay(to).toISOString() : undefined,
      zipLayout: withZip ? (this.flatLayout() ? 'flat' : 'nested') : undefined,
    };

    this.exporting.set(true);
    this.result.set(null);
    this.error.set(null);
    this.metadataError.set(null);
    try {
      this.result.set(await this.storage.exportDataset!(options));
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.exporting.set(false);
    }
  }
}
