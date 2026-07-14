import { Component, computed, input } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';

/** Shows how far a speaker is through the current batch of sentences (PRD 6.1). */
@Component({
  selector: 'app-batch-progress',
  imports: [MatProgressBarModule],
  templateUrl: './batch-progress.html',
  styleUrl: './batch-progress.scss',
})
export class BatchProgress {
  readonly completed = input.required<number>();
  readonly total = input.required<number>();

  protected readonly percent = computed(() =>
    this.total() === 0 ? 0 : Math.min(100, (this.completed() / this.total()) * 100),
  );
}
