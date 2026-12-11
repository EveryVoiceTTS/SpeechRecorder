import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { provideNativeDateAdapter } from '@angular/material/core';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';

import { startOfDay, startOfNextDay } from '../../core/dates';
import {
  ExportManifest,
  ExportOptions,
  ExportResult,
  ReviewStatusFilter,
} from '../../core/models/export';
import { PromptService } from '../../core/services/prompt';
import { ReviewService } from '../../core/services/review';
import { STORAGE_ADAPTOR } from '../../core/storage/storage-adaptor.token';
import { ExportHistory } from './export-history/export-history';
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
 * It also plans a zip with the audio, which the browser builds only if the
 * coordinator chooses to save it (see `export-zip.ts` and `ZipDownload`).
 * Planning only signs links to the audio; nothing is downloaded until then.
 *
 * Valid clips are always included, with their corrected text where a reviewer
 * gave one; unreviewed and invalid clips can be added. Languages, datasets,
 * speakers and the recording dates narrow it down; none chosen means all.
 *
 * Earlier exports are listed below the form (`ExportHistory`).
 */
@Component({
  selector: 'app-export-page',
  imports: [
    ExportHistory,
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
  private readonly snackBar = inject(MatSnackBar);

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
  /** Counts exports made on this page, so the list of earlier ones reloads. */
  protected readonly exportsMade = signal(0);

  protected readonly options = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.promptService.filterOptions(),
  });
  protected readonly speakers = resource({
    params: () => (this.available ? true : undefined),
    loader: () => this.reviewService.speakers(),
    defaultValue: [],
  });

  /** Display names by id, for describing earlier exports. */
  protected readonly names = computed(() => {
    const options = this.options.value();
    return new Map(
      [...(options?.languages ?? []), ...(options?.datasets ?? []), ...this.speakers.value()].map(
        (item) => [item.id, item.displayName],
      ),
    );
  });

  /** Fills in the form with an earlier export's choices. */
  protected useFilters(manifest: ExportManifest): void {
    const { filters } = manifest;
    this.languageIds.set(filters.language_ids ?? []);
    this.datasetIds.set(filters.dataset_ids ?? []);
    this.speakerIds.set(filters.speaker_ids ?? []);
    this.includeUnreviewed.set(filters.review_statuses.includes('unreviewed'));
    this.includeInvalid.set(filters.review_statuses.includes('invalid'));
    this.from.set(filters.recorded_from ? new Date(filters.recorded_from) : null);
    // `recorded_before` is midnight after the last day chosen.
    this.to.set(
      filters.recorded_before ? new Date(new Date(filters.recorded_before).getTime() - 1) : null,
    );
    this.flatLayout.set(manifest.zip_layout === 'flat');
    this.snackBar.open('The form now has that export’s choices.', undefined, { duration: 4000 });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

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

  /** Writes the export's metadata to storage and plans a zip of its audio. */
  protected async createExport(): Promise<void> {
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
      zipLayout: this.flatLayout() ? 'flat' : 'nested',
    };

    this.exporting.set(true);
    this.result.set(null);
    this.error.set(null);
    this.metadataError.set(null);
    try {
      this.result.set(await this.storage.exportDataset!(options));
      this.exportsMade.update((count) => count + 1);
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.exporting.set(false);
    }
  }
}
