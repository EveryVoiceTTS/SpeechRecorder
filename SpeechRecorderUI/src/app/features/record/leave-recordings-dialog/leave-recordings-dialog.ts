import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

export interface LeaveRecordingsDialogData {
  /** How many recordings haven't been submitted. */
  count: number;
}

/**
 * Asks before leaving the Record page with recordings that weren't submitted.
 * Closes with `true` to leave, and `false` (or nothing) to stay.
 */
@Component({
  selector: 'app-leave-recordings-dialog',
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>Leave without submitting?</h2>
    <mat-dialog-content>
      <p>
        You have {{ data.count === 1 ? '1 recording' : data.count + ' recordings' }} that
        {{ data.count === 1 ? "hasn't" : "haven't" }} been submitted. If you leave now,
        {{ data.count === 1 ? 'it' : 'they' }} will be discarded.
      </p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton [mat-dialog-close]="true">Leave</button>
      <button type="button" matButton="filled" [mat-dialog-close]="false" cdkFocusInitial>
        Stay
      </button>
    </mat-dialog-actions>
  `,
})
export class LeaveRecordingsDialog {
  protected readonly data = inject<LeaveRecordingsDialogData>(MAT_DIALOG_DATA);
}
