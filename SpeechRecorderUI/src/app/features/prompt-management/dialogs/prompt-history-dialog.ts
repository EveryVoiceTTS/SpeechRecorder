import { DatePipe } from '@angular/common';
import { Component, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

import { ManagedPrompt } from '../../../core/models/prompt';
import { PromptAdminService } from '../../../core/services/prompt-admin';

/** Lists every version of a prompt, oldest first. */
@Component({
  selector: 'app-prompt-history-dialog',
  imports: [DatePipe, MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>History of prompt #{{ prompt.id }}</h2>
    <mat-dialog-content>
      @if (versions.isLoading()) {
        <p role="status">Loading&hellip;</p>
      } @else if (versions.error(); as error) {
        <p class="dialog__error" role="alert">{{ error.message }}</p>
      } @else {
        <ol class="dialog__list">
          @for (version of versions.value(); track version.id) {
            <li [attr.aria-current]="version.id === prompt.id ? 'true' : null">
              <div>
                <strong>#{{ version.id }}</strong> &middot;
                <span class="prompt-text">{{ version.text }}</span>
              </div>
              <div class="dialog__hint">
                Added {{ version.createdAt | date: 'mediumDate' }} &middot;
                {{ version.clipCount }} recording{{ version.clipCount === 1 ? '' : 's' }}
                &middot;
                @if (version.retiredAt; as retiredAt) {
                  Retired {{ retiredAt | date: 'mediumDate' }} ({{ version.retiredReason }})
                } @else {
                  Active
                }
              </div>
            </li>
          }
        </ol>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton mat-dialog-close>Close</button>
    </mat-dialog-actions>
  `,
  styleUrl: './dialogs.scss',
})
export class PromptHistoryDialog {
  private readonly admin = inject(PromptAdminService);
  protected readonly prompt = inject<{ prompt: ManagedPrompt }>(MAT_DIALOG_DATA).prompt;

  protected readonly versions = resource({
    loader: () => this.admin.history(this.prompt.id),
    defaultValue: [],
  });
}
