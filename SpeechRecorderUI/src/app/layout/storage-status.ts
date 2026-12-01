import { Component, computed, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

import { ClipService } from '../core/services/clip';

/**
 * Toolbar icon showing whether the configured storage backend is reachable.
 * Runs the adaptor's `healthCheck()` once on load; clicking the icon re-checks.
 *
 * QUESTION: the PRD doesn't specify a storage status display. Assumed a toolbar icon
 * visible to every signed-in user, checked on load and on demand. There's no polling,
 * because some adaptors' health checks make network requests (WebDAV lists the root
 * folder each time). Should speakers see this, or only coordinators/admins?
 */
@Component({
  selector: 'app-storage-status',
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule, MatTooltipModule],
  template: `
    <button
      mat-icon-button
      type="button"
      [matTooltip]="label()"
      [attr.aria-label]="label()"
      (click)="recheck()"
    >
      @if (health.isLoading()) {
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

  protected readonly health = resource({
    loader: () => this.clipService.healthCheck(),
  });

  protected readonly isOk = computed(
    () => !this.health.error() && this.health.value()?.ok === true,
  );

  /** Used as both the tooltip and the button's accessible name. */
  protected readonly label = computed(() => {
    if (this.health.isLoading()) return 'Storage: checking…';
    const error = this.health.error();
    if (error) return `Storage: unreachable (${error.message}). Click to re-check.`;
    const status = this.health.value();
    const message = status?.message ?? (status?.ok ? 'ok' : 'unavailable');
    return `Storage: ${message}. Click to re-check.`;
  });

  protected recheck(): void {
    this.health.reload();
  }
}
