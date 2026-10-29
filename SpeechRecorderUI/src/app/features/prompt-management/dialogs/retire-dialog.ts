import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

export interface RetireDialogData {
  /** E.g. "Retire prompt #12" or "Retire 3 datasets". */
  title: string;
  /** What retiring means for what's being retired. */
  description: string;
}

/**
 * Asks why a prompt or dataset is being retired. Closes with the reason, or
 * with nothing if cancelled. The caller does the retiring.
 */
@Component({
  selector: 'app-retire-dialog',
  imports: [
    FormField,
    FormRoot,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <form id="retire-form" [formRoot]="retireForm" class="dialog__form">
        <p>{{ data.description }}</p>
        <mat-form-field appearance="outline">
          <mat-label>Reason</mat-label>
          <input matInput [formField]="retireForm.reason" />
          <mat-hint>For example, "Doesn't fit this project"</mat-hint>
          @for (error of retireForm.reason().errors(); track error.kind) {
            <mat-error>{{ error.message }}</mat-error>
          }
        </mat-form-field>
      </form>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton mat-dialog-close>Cancel</button>
      <button type="submit" form="retire-form" matButton="filled">Retire</button>
    </mat-dialog-actions>
  `,
  styleUrl: './dialogs.scss',
})
export class RetireDialog {
  private readonly dialogRef = inject<MatDialogRef<RetireDialog, string>>(MatDialogRef);
  protected readonly data = inject<RetireDialogData>(MAT_DIALOG_DATA);

  private readonly model = signal({ reason: '' });
  protected readonly retireForm = form(
    this.model,
    (path) => required(path.reason, { message: 'Enter a reason.' }),
    {
      submission: {
        action: async () => this.dialogRef.close(this.model().reason.trim()),
      },
    },
  );
}
