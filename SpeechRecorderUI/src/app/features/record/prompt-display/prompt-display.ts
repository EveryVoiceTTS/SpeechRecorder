import { Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

import { Prompt } from '../../../core/models/prompt';

/** Displays one prompt in large, legible text (PRD 6.1, 7). */
@Component({
  selector: 'app-prompt-display',
  imports: [MatCardModule],
  templateUrl: './prompt-display.html',
  styleUrl: './prompt-display.scss',
})
export class PromptDisplay {
  readonly prompt = input.required<Prompt>();
}
