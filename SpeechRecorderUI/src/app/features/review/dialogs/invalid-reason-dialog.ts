import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { ReviewableClip } from '../../../core/models/review';

/** What the dialog closes with: the optional reason (empty if none). */
export interface InvalidReasonResult {
  reason: string;
}

/**
 * Marks a clip invalid with an optional reason (PRD 5.3). Closes with the
 * reason, or with nothing if cancelled. The caller saves the review.
 */
@Component({
  selector: 'app-invalid-reason-dialog',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <h2 mat-dialog-title>Mark clip invalid</h2>
    <mat-dialog-content>
      <form id="invalid-reason-form" [formRoot]="reasonForm" class="review-dialog__form">
        <p>
          Prompt #{{ clip.promptId }}: "<span class="prompt-text">{{ clip.textRecorded }}</span
          >". The speaker will be asked to record it again, and this clip won't be exported.
        </p>
        <mat-form-field appearance="outline">
          <mat-label>Reason (optional)</mat-label>
          <input matInput [formField]="reasonForm.reason" />
          <mat-hint>For example, "Background noise" or "Cut off at the end"</mat-hint>
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton mat-dialog-close>Cancel</button>
      <button type="submit" form="invalid-reason-form" matButton="filled">Mark invalid</button>
    </mat-dialog-actions>
  `,
  styleUrl: './review-dialogs.scss',
})
export class InvalidReasonDialog {
  private readonly dialogRef =
    inject<MatDialogRef<InvalidReasonDialog, InvalidReasonResult>>(MatDialogRef);
  protected readonly clip = inject<{ clip: ReviewableClip }>(MAT_DIALOG_DATA).clip;

  private readonly model = signal({ reason: this.clip.reason ?? '' });
  protected readonly reasonForm = form(this.model, () => undefined, {
    submission: {
      action: async () => this.dialogRef.close({ reason: this.model().reason.trim() }),
    },
  });
}
