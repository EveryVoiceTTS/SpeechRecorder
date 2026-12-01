import { DatePipe } from '@angular/common';
import { Component, inject, resource } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

import { ManagedPrompt } from '../../../core/models/prompt';
import { PromptAdminService } from '../../../core/services/prompt-admin';

/**
 * Shows why speakers skipped a prompt and the corrections they suggested.
 * "Use this suggestion" closes with that text, so the caller can open the
 * edit dialog with it.
 */
@Component({
  selector: 'app-prompt-skips-dialog',
  imports: [DatePipe, MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>Skips of prompt #{{ prompt.id }}</h2>
    <mat-dialog-content>
      <p class="prompt-text">"{{ prompt.text }}"</p>
      @if (skips.isLoading()) {
        <p role="status">Loading&hellip;</p>
      } @else if (skips.error(); as error) {
        <p class="dialog__error" role="alert">{{ error.message }}</p>
      } @else {
        <ul class="dialog__list">
          @for (skip of skips.value(); track $index) {
            <li>
              <div>
                @if (skip.reasons.length > 0) {
                  {{ skip.reasons.join(', ') }}
                } @else {
                  <span class="dialog__hint">No reason given</span>
                }
                <span class="dialog__hint">
                  &middot; {{ skip.skippedAt | date: 'mediumDate' }}</span
                >
              </div>
              @if (skip.suggestion; as suggestion) {
                <div>
                  Suggested: <strong class="prompt-text">{{ suggestion }}</strong>
                  @if (canEdit) {
                    <button type="button" matButton (click)="useSuggestion(suggestion)">
                      Use this suggestion
                    </button>
                  }
                </div>
              }
            </li>
          } @empty {
            <li class="dialog__hint">Nobody has skipped this prompt.</li>
          }
        </ul>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton mat-dialog-close>Close</button>
    </mat-dialog-actions>
  `,
  styleUrl: './dialogs.scss',
})
export class PromptSkipsDialog {
  private readonly dialogRef = inject<MatDialogRef<PromptSkipsDialog, string>>(MatDialogRef);
  private readonly admin = inject(PromptAdminService);
  protected readonly prompt = inject<{ prompt: ManagedPrompt }>(MAT_DIALOG_DATA).prompt;

  /** A retired prompt can't be edited; its current version can. */
  protected readonly canEdit = this.prompt.retiredAt === null;

  protected readonly skips = resource({
    loader: () => this.admin.skipsFor(this.prompt.id),
    defaultValue: [],
  });

  protected useSuggestion(suggestion: string): void {
    this.dialogRef.close(suggestion);
  }
}
