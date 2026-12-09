import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';

import { MAX_SKIP_REASON_LENGTH } from '../../../core/models/clip';

export interface SkipPromptDialogData {
  /** The reasons to choose from (`recording.skip_reasons`). */
  reasons: readonly string[];
  /** Also offer "Other", with a text box (`recording.allow_other_skip_reason`). */
  allowOther: boolean;
}

/** The "Other" choice, kept apart from any reason the config lists. */
const OTHER = Symbol('other');

/**
 * Asks for an optional reason before skipping a prompt (PRD 5.1 step 4). The
 * reasons come from the community config (`recording.skip_reasons`, decided
 * 2026-12-08), plus "Other" with a text box when `allow_other_skip_reason` is
 * on. With no reasons listed, there's just the text box.
 *
 * A pop-up rather than a form on the page (decided 2026-12-08), so opening it
 * doesn't push the recording controls down. "Skip prompt" has the focus at
 * first, so S then Enter skips without a reason.
 *
 * Closes with the reason ('' for none), or with nothing on Cancel. (Not
 * `mat-dialog-close` on Cancel: with no value, it closes with '', which here
 * means "skip without a reason".)
 *
 * A reason stays optional, even when the config lists some (decided
 * 2026-12-09): skipping should stay quick, and a required choice tends to get
 * the first option clicked, which makes the reasons less trustworthy.
 */
@Component({
  selector: 'app-skip-prompt-dialog',
  imports: [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatRadioModule],
  templateUrl: './skip-prompt-dialog.html',
  styleUrl: './skip-prompt-dialog.scss',
})
export class SkipPromptDialog {
  protected readonly data = inject<SkipPromptDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<SkipPromptDialog, string>>(MatDialogRef);

  protected readonly other = OTHER;
  protected readonly maxLength = MAX_SKIP_REASON_LENGTH;
  protected readonly choice = signal<string | typeof OTHER | null>(null);
  protected readonly otherText = signal('');

  /** The text box shows for "Other", or on its own when no reasons are listed. */
  protected readonly showText = computed(
    () => this.data.allowOther && (this.data.reasons.length === 0 || this.choice() === OTHER),
  );

  protected cancel(): void {
    this.dialogRef.close();
  }

  protected confirm(): void {
    const choice = this.choice();
    const reason = this.showText() ? this.otherText() : typeof choice === 'string' ? choice : '';
    this.dialogRef.close(reason.trim());
  }
}
