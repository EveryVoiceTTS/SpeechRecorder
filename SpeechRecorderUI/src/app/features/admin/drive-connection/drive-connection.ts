import { DatePipe } from '@angular/common';
import { Component, inject, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ActivatedRoute } from '@angular/router';

import { StorageConnectionService } from '../../../core/services/storage-connection';

/** What Google's sign-in came back with, from `?drive=` on the Admin page. */
const RETURN_MESSAGES: Record<string, string> = {
  connected: 'Google Drive is connected.',
  cancelled: 'Connecting Google Drive was cancelled.',
  not_allowed: 'Only coordinators can connect Google Drive.',
  failed: "Google Drive couldn't be connected. Please try again.",
};

/**
 * The Admin page's Google Drive section, for coordinators. Shown only when
 * the broker stores recordings in Google Drive: until a coordinator connects
 * their Drive, nobody can save recordings.
 */
@Component({
  selector: 'app-drive-connection',
  imports: [DatePipe, MatButtonModule, MatIconModule, MatProgressBarModule],
  templateUrl: './drive-connection.html',
  styleUrl: './drive-connection.scss',
})
export class DriveConnection {
  private readonly connections = inject(StorageConnectionService);
  private readonly route = inject(ActivatedRoute);

  protected readonly status = resource({
    loader: () => (this.connections.available ? this.connections.status() : Promise.resolve(null)),
  });
  protected readonly returnMessage =
    RETURN_MESSAGES[this.route.snapshot.queryParamMap.get('drive') ?? ''] ?? null;
  protected readonly redirecting = signal(false);
  protected readonly connectError = signal<string | null>(null);

  protected async connect(): Promise<void> {
    this.redirecting.set(true);
    this.connectError.set(null);
    try {
      // Come back to this page, without an earlier ?drive= result.
      const returnTo = new URL(window.location.href);
      returnTo.searchParams.delete('drive');
      window.location.assign(await this.connections.driveSignInUrl(returnTo.toString()));
    } catch (error) {
      this.redirecting.set(false);
      this.connectError.set((error as Error).message);
    }
  }
}
