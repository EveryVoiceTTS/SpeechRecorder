import { Component, input, output } from '@angular/core';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { PromptFilter, PromptFilterOptions } from '../../../core/models/prompt';

/**
 * Lets a speaker choose which prompts to record: language, dataset, category,
 * and whether the order is randomized (PRD 5.1 step 3).
 */
@Component({
  selector: 'app-prompt-filters',
  imports: [MatFormFieldModule, MatSelectModule, MatSlideToggleModule],
  templateUrl: './prompt-filters.html',
  styleUrl: './prompt-filters.scss',
})
export class PromptFilters {
  readonly options = input.required<PromptFilterOptions>();
  readonly filter = input.required<PromptFilter>();
  /** Filters are locked while the current batch has recordings in it. */
  readonly disabled = input(false);
  readonly filterChange = output<PromptFilter>();

  protected update(change: Partial<PromptFilter>): void {
    this.filterChange.emit({ ...this.filter(), ...change });
  }
}
