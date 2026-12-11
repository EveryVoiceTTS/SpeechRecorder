import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';

import { ReviewableClip } from '../../../core/models/review';

export interface InvalidReasonDialogData {
  clip: ReviewableClip;
  /** The reasons to choose from (`review.invalid_reasons`). */
  reasons: readonly string[];
  /** Also offer "Other", with a text box (`review.allow_other_invalid_reason`). */
  allowOther: boolean;
}

/** What the dialog closes with: the optional reason (empty if none). */
export interface InvalidReasonResult {
  reason: string;
}

/** The "Other" choice, kept apart from any reason the config lists. */
const OTHER = Symbol('other');

/** Reasons are stored with at most this many characters, like skip reasons. */
const MAX_REASON_LENGTH = 150;

/**
 * Marks a clip invalid with an optional reason (PRD 5.3). The reasons come
 * from the community config (`review.invalid_reasons`, added 2026-12-10), plus
 * "Other" with a text box when `allow_other_invalid_reason` is on; with no
 * reasons listed, there's just the text box. It works like the Record page's
 * skip dialog, and a reason stays optional for the same reason: a required
 * choice tends to get the first option clicked.
 *
 * A clip already marked invalid opens with its reason chosen (or typed under
 * "Other"). Closes with the reason, or with nothing if cancelled. The caller
 * saves the review.
 */
@Component({
  selector: 'app-invalid-reason-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatRadioModule],
  template: `
    <h2 mat-dialog-title>Mark clip invalid</h2>
    <mat-dialog-content class="review-dialog__form">
      <p>
        The speaker will be asked to record "<span class="prompt-text">{{
          data.clip.textRecorded
        }}</span
        >" again, and this clip won't be exported.
      </p>
      <p id="invalid-reason-label">What's wrong with it? (optional)</p>

      @if (reasons.length > 0) {
        <mat-radio-group
          class="review-dialog__reasons"
          aria-labelledby="invalid-reason-label"
          [value]="choice()"
          (change)="choice.set($event.value)"
        >
          @for (reason of reasons; track reason) {
            <mat-radio-button [value]="reason">{{ reason }}</mat-radio-button>
          }
          @if (data.allowOther) {
            <mat-radio-button [value]="other">Other</mat-radio-button>
          }
        </mat-radio-group>
      }

      @if (showText()) {
        <mat-form-field appearance="outline">
          <mat-label>{{ reasons.length > 0 ? 'Your reason' : 'Reason' }}</mat-label>
          <input
            matInput
            type="text"
            [attr.maxlength]="maxLength"
            [value]="otherText()"
            (input)="otherText.set($any($event.target).value)"
            (keydown.enter)="confirm()"
          />
          @if (reasons.length === 0) {
            <mat-hint>For example, "Background noise" or "Cut off at the end"</mat-hint>
          }
        </mat-form-field>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button type="button" matButton (click)="cancel()">Cancel</button>
      <button type="button" matButton="filled" cdkFocusInitial (click)="confirm()">
        Mark invalid
      </button>
    </mat-dialog-actions>
  `,
  styleUrl: './review-dialogs.scss',
})
export class InvalidReasonDialog {
  protected readonly data = inject<InvalidReasonDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<InvalidReasonDialog, InvalidReasonResult>>(MatDialogRef);

  protected readonly other = OTHER;
  protected readonly maxLength = MAX_REASON_LENGTH;

  private readonly current =
    this.data.clip.status === 'invalid' ? (this.data.clip.reason ?? '') : '';
  /**
   * The reasons to choose from. A reason no longer in the config (it was
   * changed after this clip was reviewed) is added when there's no "Other"
   * to hold it, so saving again doesn't drop it.
   */
  protected readonly reasons =
    this.current && !this.data.allowOther && !this.data.reasons.includes(this.current)
      ? [...this.data.reasons, this.current]
      : this.data.reasons;
  private readonly listed = this.reasons.includes(this.current);

  /** A listed reason, "Other", or nothing chosen yet. */
  protected readonly choice = signal<string | typeof OTHER | null>(
    this.listed ? this.current : this.current && this.data.allowOther ? OTHER : null,
  );
  protected readonly otherText = signal(this.listed ? '' : this.current);

  /** The text box shows for "Other", or on its own when no reasons are listed. */
  protected readonly showText = computed(
    () => this.data.allowOther && (this.reasons.length === 0 || this.choice() === OTHER),
  );

  protected cancel(): void {
    this.dialogRef.close();
  }

  protected confirm(): void {
    const choice = this.choice();
    const reason = this.showText() ? this.otherText() : typeof choice === 'string' ? choice : '';
    this.dialogRef.close({ reason: reason.trim().slice(0, MAX_REASON_LENGTH) });
  }
}
