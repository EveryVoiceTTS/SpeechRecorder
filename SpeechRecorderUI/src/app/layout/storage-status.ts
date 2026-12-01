import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

import { ClipService } from '../core/services/clip';

/** What the icon shows: still checking, or whether recordings can be saved and why not. */
type StorageState = { checking: true } | { checking: false; ok: boolean; message: string };

/**
 * Toolbar icon showing whether recordings can be saved right now.
 *
 * It re-checks the storage adaptor's `healthCheck()` on load, when the browser goes
 * back online, after each submitted batch, and when clicked. It shows an error while
 * the browser is offline, and after a batch fails to save until the next save
 * succeeds or the speaker re-checks.
 *
 * QUESTION: the PRD doesn't specify a storage status display. Assumed a toolbar icon
 * visible to every signed-in user, checked on load and on demand. There's no polling,
 * because some adaptors' health checks make network requests (WebDAV lists the root
 * folder each time). Should speakers see this, or only coordinators/admins?
 *
 * QUESTION: a failed save also turns the icon red when the audio saved but the
 * Supabase clip record didn't, since either way the batch wasn't saved. Should the icon
 * cover only the storage backend instead?
 */
@Component({
  selector: 'app-storage-status',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatTooltipModule],
  host: {
    '(window:online)': 'online.set(true)',
    '(window:offline)': 'online.set(false)',
  },
  template: `
    <button
      mat-icon-button
      type="button"
      [matTooltip]="label()"
      [attr.aria-label]="label()"
      (click)="recheck()"
    >
      @if (state().checking) {
        <mat-progress-spinner mode="indeterminate" diameter="20" aria-hidden="true" />
      } @else if (isOk()) {
        <mat-icon class="storage-status--ok" aria-hidden="true">cloud_done</mat-icon>
      } @else {
        <mat-icon class="storage-status--error" aria-hidden="true">cloud_off</mat-icon>
      }
    </button>
  `,
  styles: `
    /* FIXME: Material has no "success" color role; primary stands in for "ok". */
    .storage-status--ok {
      color: var(--mat-sys-primary);
    }

    .storage-status--error {
      color: var(--mat-sys-error);
    }
  `,
})
export class StorageStatus {
  private readonly clipService = inject(ClipService);

  /** Whether the browser has a network connection, kept current by the host listeners. */
  protected readonly online = signal(inject(DOCUMENT).defaultView?.navigator.onLine ?? true);

  /** Re-runs whenever the connection comes back or a batch save succeeds or fails. */
  protected readonly health = resource({
    params: () => ({ online: this.online(), saveError: this.clipService.lastSaveError() }),
    loader: () => this.clipService.healthCheck(),
  });

  protected readonly state = computed<StorageState>(() => {
    if (!this.online()) {
      return { checking: false, ok: false, message: 'offline, recordings can’t be saved' };
    }
    if (this.health.isLoading()) return { checking: true };

    const error = this.health.error();
    if (error) return { checking: false, ok: false, message: `unreachable (${error.message})` };

    const saveError = this.clipService.lastSaveError();
    const status = this.health.value();
    if (saveError) {
      // Prefer the adaptor's own explanation (e.g. "connection failed") when it has one.
      const reason = status && !status.ok && status.message ? status.message : saveError;
      return { checking: false, ok: false, message: `last save failed (${reason})` };
    }
    return {
      checking: false,
      ok: status?.ok === true,
      message: status?.message ?? (status?.ok ? 'ok' : 'unavailable'),
    };
  });

  protected readonly isOk = computed(() => {
    const state = this.state();
    return !state.checking && state.ok;
  });

  /** Used as both the tooltip and the button's accessible name. */
  protected readonly label = computed(() => {
    const state = this.state();
    if (state.checking) return 'Storage: checking…';
    return `Storage: ${state.message}. Click to re-check.`;
  });

  protected recheck(): void {
    if (this.clipService.lastSaveError()) {
      // Clearing the error changes the resource's params, which re-runs the check.
      this.clipService.clearSaveError();
    } else {
      this.health.reload();
    }
  }
}
