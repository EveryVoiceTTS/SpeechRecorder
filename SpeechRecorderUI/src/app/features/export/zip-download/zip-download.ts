import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ExportZipPlan } from '@speech-recorder/storage-adaptor';

import { EXPORTING_DOCS_URL } from '../../../core/docs';
import { STORAGE_ADAPTOR } from '../../../core/storage/storage-adaptor.token';
import { canStreamToDisk, chooseZipFile, IN_MEMORY_ZIP_LIMIT_BYTES, saveZip } from '../export-zip';

type ZipState = 'ready' | 'saving' | 'saved' | 'failed';

/**
 * Saves an export zip, once the storage broker has planned it. Before the
 * coordinator starts, it says how big the zip is and what can get in the way:
 * the storage provider's data-transfer (egress) allowance, disk space, keeping
 * the tab open, and this browser's limit.
 *
 * QUESTION: the app can't see how much of the egress allowance is left (that
 * needs the provider's own account access), so it only warns. Should the app
 * also count what it has exported this month?
 */
@Component({
  selector: 'app-zip-download',
  imports: [DecimalPipe, MatButtonModule, MatIconModule, MatProgressBarModule],
  templateUrl: './zip-download.html',
  styleUrl: './zip-download.scss',
})
export class ZipDownload {
  private readonly storage = inject(STORAGE_ADAPTOR);

  readonly plan = input.required<ExportZipPlan>();
  /** The suggested file name, ending in `.zip`. */
  readonly fileName = input.required<string>();

  protected readonly docsUrl = EXPORTING_DOCS_URL;
  protected readonly streamsToDisk = canStreamToDisk();
  protected readonly size = computed(() => formatBytes(this.plan().estimatedBytes));
  protected readonly tooBigForThisBrowser = computed(
    () => !this.streamsToDisk && this.plan().estimatedBytes > IN_MEMORY_ZIP_LIMIT_BYTES,
  );

  protected readonly state = signal<ZipState>('ready');
  protected readonly done = signal(0);
  protected readonly missing = signal(0);
  protected readonly error = signal<string | null>(null);

  protected async save(): Promise<void> {
    // The save dialog has to open straight from the click, before anything else.
    const target = await chooseZipFile(this.fileName());
    if (this.streamsToDisk && !target) return; // cancelled

    this.state.set('saving');
    this.done.set(0);
    this.error.set(null);
    try {
      const missing = await saveZip(this.plan(), this.fileName(), target, {
        freshLink: (clipId) => this.storage.getRecordingUrl!(clipId),
        onProgress: (done) => this.done.set(done),
      });
      this.missing.set(missing.length);
      this.state.set('saved');
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : String(error));
      this.state.set('failed');
    }
  }
}

/** 1_234_567_890 as "1.2 GB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}
