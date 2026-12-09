import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';

import { FilterOption, PromptFilter, PromptFilterOptions } from '../../../core/models/prompt';

/**
 * Lets a speaker choose which prompts to record: language, dataset, category,
 * and whether the order is randomized (PRD 5.1 step 3).
 *
 * Shown as one line saying what's chosen, with "Change filters" to open the
 * full form (decided 2026-12-08), so the filters don't take space from the
 * prompt once they're set. While locked, the button stays (disabled, with a
 * lock), so the line doesn't change size when the first recording is made.
 */
@Component({
  selector: 'app-prompt-filters',
  imports: [
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTooltipModule,
  ],
  templateUrl: './prompt-filters.html',
  styleUrl: './prompt-filters.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PromptFilters {
  readonly options = input.required<PromptFilterOptions>();
  readonly filter = input.required<PromptFilter>();
  /** Filters are locked while the current batch has recordings in it. */
  readonly disabled = input(false);
  /**
   * Whether the full form is open. Kept by the parent, because changing a
   * filter reloads the page's prompts, which recreates this component.
   */
  readonly open = model(false);
  readonly filterChange = output<PromptFilter>();

  protected readonly lockedHint = 'Submit this batch to change these filters.';

  /** e.g. "Test language, any dataset, random order". */
  protected readonly summary = computed(() => {
    const { languages, datasets, categories } = this.options();
    const filter = this.filter();
    const nameOf = (list: FilterOption[], id: string | null, any: string) =>
      list.find((item) => item.id === id)?.displayName ?? any;

    const parts = [
      nameOf(languages, filter.languageId, 'any language'),
      nameOf(datasets, filter.datasetId, 'any dataset'),
    ];
    if (categories.length > 0) {
      parts.push(nameOf(categories, filter.categoryId, 'any category'));
    }
    parts.push(filter.randomized ? 'random order' : 'in order');
    const text = parts.join(', ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  });

  protected toggleOpen(): void {
    // `disabledInteractive` keeps the button focusable (for its tooltip), so
    // clicks still arrive here.
    if (this.disabled()) return;
    this.open.update((open) => !open);
  }

  protected update(change: Partial<PromptFilter>): void {
    this.filterChange.emit({ ...this.filter(), ...change });
  }
}
