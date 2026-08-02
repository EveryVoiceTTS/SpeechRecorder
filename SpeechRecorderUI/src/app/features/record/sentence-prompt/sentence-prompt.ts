import { Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';

import { Sentence } from '../../../core/models/sentence';

/** Displays one sentence in large, legible text (PRD 6.1, 7). */
@Component({
  selector: 'app-sentence-prompt',
  imports: [MatCardModule],
  templateUrl: './sentence-prompt.html',
  styleUrl: './sentence-prompt.scss',
})
export class SentencePrompt {
  readonly sentence = input.required<Sentence>();
}
