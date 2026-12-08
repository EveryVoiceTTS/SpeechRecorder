import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, output, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import type { ExportManifest, PastExport } from '../../../core/models/export';
import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';
import { downloadFilesAsZip } from '../export-zip';
import { describeFilters } from './describe-filters';

/** An earlier export, with what its `export.json` says (null if it couldn't be read). */
interface ListedExport extends PastExport {
  manifest: ExportManifest | null;
}

/**
 * The most recent exports, newest first, read from `exports/` in storage
 * (added 2026-12-08). Each can be downloaded again (its metadata, as a zip),
 * or its choices copied into the form above to export the same clips again,
 * with their current reviews and audio.
 *
 * QUESTION: only the last 20 are listed, and older ones aren't reachable
 * here. Enough, or should older exports be pageable?
 */
@Component({
  selector: 'app-export-history',
  imports: [DatePipe, MatButtonModule, MatCardModule, MatProgressSpinnerModule],
  templateUrl: './export-history.html',
  styleUrl: './export-history.scss',
})
export class ExportHistory {
  private readonly storage = inject(STORAGE_ADAPTOR);

  /** Change it to read the list again (e.g. after a new export). */
  readonly refresh = input(0);
  /** Display names by id, for languages, datasets and speakers. */
  readonly names = input<ReadonlyMap<string, string>>(new Map());
  /** The coordinator chose "Use these choices" on an export. */
  readonly useFilters = output<ExportManifest>();

  protected readonly exports = resource({
    params: () => ({ refresh: this.refresh() }),
    loader: async () => {
      const exports = (await this.storage.listExports?.()) ?? [];
      return Promise.all(exports.map(withManifest));
    },
  });
  protected readonly downloading = signal<string | null>(null);
  protected readonly downloadError = signal<string | null>(null);

  protected readonly describe = computed(() => {
    const names = this.names();
    return (manifest: ExportManifest) => describeFilters(manifest.filters, names);
  });

  protected async download(entry: ListedExport): Promise<void> {
    this.downloading.set(entry.folder);
    this.downloadError.set(null);
    try {
      const time = entry.folder.split('/').pop();
      await downloadFilesAsZip(entry.files, `speech-recorder-export-${time}-metadata.zip`);
    } catch (error) {
      this.downloadError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.downloading.set(null);
    }
  }
}

/** Reads the export's `export.json` through its link. */
async function withManifest(entry: PastExport): Promise<ListedExport> {
  const link = entry.files.find((file) => file.name === 'export.json');
  try {
    const response = link ? await fetch(link.url) : null;
    const manifest = response?.ok ? ((await response.json()) as ExportManifest) : null;
    return { ...entry, manifest };
  } catch {
    return { ...entry, manifest: null };
  }
}
