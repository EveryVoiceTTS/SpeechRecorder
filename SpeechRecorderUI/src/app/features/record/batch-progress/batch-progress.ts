import { Component, computed, input, output } from '@angular/core';
import { type MatButtonAppearance, MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * Where a prompt in the batch is up to: not recorded yet, recorded but not
 * yet accepted, or accepted and ready to submit.
 */
export type SlotStatus = 'empty' | 'pending' | 'accepted';

/**
 * One rounded status box per prompt in the batch, CommonVoice-style (PRD 6.1
 * progress indicator). Clicking a box goes to that prompt.
 */
@Component({
  selector: 'app-batch-progress',
  imports: [MatButtonModule, MatIconModule],
  templateUrl: './batch-progress.html',
  styleUrl: './batch-progress.scss',
})
export class BatchProgress {
  readonly statuses = input.required<readonly SlotStatus[]>();
  readonly currentIndex = input.required<number>();
  readonly selectSlot = output<number>();

  /** Filled once accepted, lightly filled while waiting to be accepted. */
  protected readonly appearance: Record<SlotStatus, MatButtonAppearance> = {
    empty: 'outlined',
    pending: 'tonal',
    accepted: 'filled',
  };

  protected readonly acceptedCount = computed(
    () => this.statuses().filter((status) => status === 'accepted').length,
  );

  protected pillLabel(status: SlotStatus, index: number): string {
    const description = {
      empty: 'not recorded',
      pending: 'recorded, not accepted yet',
      accepted: 'accepted',
    }[status];
    return `Prompt ${index + 1}: ${description}`;
  }
}
