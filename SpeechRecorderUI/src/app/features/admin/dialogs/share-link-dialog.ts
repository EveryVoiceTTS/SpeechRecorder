import { Clipboard } from '@angular/cdk/clipboard';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

export interface ShareLinkDialogData {
  title: string;
  /** Who the link is for and what it does. */
  description: string;
  link: string;
}

/**
 * Shows a newly created invite or reset link once, with a Copy button. The
 * link can't be shown again, because only a hash of its code is stored.
 */
@Component({
  selector: 'app-share-link-dialog',
  imports: [MatButtonModule, MatDialogModule, MatIconModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <p>{{ data.description }}</p>
      <p class="share-link__link">{{ data.link }}</p>
      <p class="share-link__warning">
        Copy it now: for security, this link won't be shown again. Share it only with this person,
        for example by text message or in person.
      </p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton="outlined" (click)="copy()">
        <mat-icon>{{ copied() ? 'check' : 'content_copy' }}</mat-icon>
        {{ copied() ? 'Copied' : 'Copy link' }}
      </button>
      <button type="button" matButton="filled" mat-dialog-close>Done</button>
    </mat-dialog-actions>
  `,
  styles: `
    .share-link__link {
      padding: 0.75rem;
      border-radius: var(--mat-sys-corner-medium);
      background: var(--mat-sys-surface-container-high);
      font-family: monospace;
      word-break: break-all;
    }

    .share-link__warning {
      font-size: 0.875rem;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class ShareLinkDialog {
  private readonly clipboard = inject(Clipboard);
  protected readonly data = inject<ShareLinkDialogData>(MAT_DIALOG_DATA);
  protected readonly copied = signal(false);

  protected copy(): void {
    this.copied.set(this.clipboard.copy(this.data.link));
  }
}
