import { Component, computed, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

import { Prompt } from '../../../core/models/prompt';

/** Prompt lengths (in characters) up to which each text size is used. */
const SHORT_PROMPT = 60;
const MEDIUM_PROMPT = 140;
const LONG_PROMPT = 240;

type PromptSize = 'short' | 'medium' | 'long' | 'longest';

/** Which text size a prompt gets. */
function promptSize(text: string): PromptSize {
  if (text.length <= SHORT_PROMPT) return 'short';
  if (text.length <= MEDIUM_PROMPT) return 'medium';
  if (text.length <= LONG_PROMPT) return 'long';
  return 'longest';
}

/**
 * Displays one prompt in large, legible text (PRD 6.1, 7).
 *
 * The card keeps the same height for every prompt, so the controls below it
 * stay in place from one prompt to the next. Longer prompts get a smaller text
 * size instead of a taller card (decided 2026-12-08). Prompts stay fairly
 * short, since a recording is at most 30 seconds; anything that still doesn't
 * fit scrolls inside the card.
 *
 * TODO: the sizes are picked by character count. Measuring whether the text
 * fits would also handle wide scripts and many stacked diacritics.
 */
@Component({
  selector: 'app-prompt-display',
  imports: [MatCardModule],
  templateUrl: './prompt-display.html',
  styleUrl: './prompt-display.scss',
})
export class PromptDisplay {
  readonly prompt = input.required<Prompt>();

  protected readonly sizeClass = computed(
    () => `prompt-display__text--${promptSize(this.prompt().text)}`,
  );
}
