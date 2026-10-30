import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { ReviewableClip } from '../../../core/models/review';

/**
 * Corrects a clip's text to match what the speaker actually said. Closes with
 * the corrected text, or with nothing if cancelled. The caller saves it, which
 * marks the clip valid; the prompt itself doesn't change.
 */
@Component({
  selector: 'app-correct-text-dialog',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <h2 mat-dialog-title>Correct the text</h2>
    <mat-dialog-content>
      <form id="correct-text-form" [formRoot]="correctionForm" class="review-dialog__form">
        <p>
          The speaker was shown prompt #{{ clip.promptId }}: "<span class="prompt-text">{{
            clip.textRecorded
          }}</span
          >". Change the text below to match what they actually said. The clip will be marked valid
          and exported with this text. The prompt itself won't change.
        </p>
        <mat-form-field appearance="outline">
          <mat-label>What was said</mat-label>
          <textarea
            matInput
            class="prompt-text"
            rows="3"
            [formField]="correctionForm.text"
          ></textarea>
          @for (error of correctionForm.text().errors(); track error.kind) {
            <mat-error>{{ error.message }}</mat-error>
          }
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton mat-dialog-close>Cancel</button>
      <button type="submit" form="correct-text-form" matButton="filled">Save as valid</button>
    </mat-dialog-actions>
  `,
  styleUrl: './review-dialogs.scss',
})
export class CorrectTextDialog {
  private readonly dialogRef = inject<MatDialogRef<CorrectTextDialog, string>>(MatDialogRef);
  protected readonly clip = inject<{ clip: ReviewableClip }>(MAT_DIALOG_DATA).clip;

  private readonly model = signal({ text: this.clip.correctedText ?? this.clip.textRecorded });
  protected readonly correctionForm = form(
    this.model,
    (path) => required(path.text, { message: 'Enter what was said.' }),
    {
      submission: {
        action: async () => this.dialogRef.close(this.model().text.trim()),
      },
    },
  );
}
