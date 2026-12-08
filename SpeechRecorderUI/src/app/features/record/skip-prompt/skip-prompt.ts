import { Component, computed, input, output, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';

import { MAX_SKIP_REASON_LENGTH } from '../../../core/models/clip';

/** The "Other" choice, kept apart from any reason the config lists. */
const OTHER = Symbol('other');

/**
 * "Skip this prompt", with an optional reason (PRD 5.1 step 4). The reasons
 * come from the community config (`recording.skip_reasons`, decided
 * 2026-12-08), plus "Other" with a text box when `allow_other_skip_reason` is
 * on. With no reasons listed, there's just the text box.
 *
 * QUESTION: a reason stays optional, as before. Should choosing one be
 * required when the config lists reasons?
 */
@Component({
  selector: 'app-skip-prompt',
  imports: [MatButtonModule, MatFormFieldModule, MatInputModule, MatRadioModule],
  templateUrl: './skip-prompt.html',
  styleUrl: './skip-prompt.scss',
})
export class SkipPrompt {
  /** The reasons to choose from (`recording.skip_reasons`). */
  readonly reasons = input<readonly string[]>([]);
  /** Also offer "Other", with a text box (`recording.allow_other_skip_reason`). */
  readonly allowOther = input(true);
  /** Emits the reason chosen or typed, or '' for none. */
  readonly skip = output<string>();

  protected readonly other = OTHER;
  protected readonly maxLength = MAX_SKIP_REASON_LENGTH;
  protected readonly open = signal(false);
  protected readonly choice = signal<string | typeof OTHER | null>(null);
  protected readonly otherText = signal('');

  /** The text box shows for "Other", or on its own when no reasons are listed. */
  protected readonly showText = computed(
    () => this.allowOther() && (this.reasons().length === 0 || this.choice() === OTHER),
  );

  protected toggle(): void {
    this.open.update((open) => !open);
    this.choice.set(null);
    this.otherText.set('');
  }

  protected confirm(): void {
    const choice = this.choice();
    const reason = this.showText() ? this.otherText() : typeof choice === 'string' ? choice : '';
    this.skip.emit(reason.trim());
    this.open.set(false);
  }
}
