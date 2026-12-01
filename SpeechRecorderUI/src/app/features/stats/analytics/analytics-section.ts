import { Component, input, model } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';

/** Where a section's data is: still loading, failed, loaded but empty, or ready to show. */
export type SectionState = 'loading' | 'error' | 'empty' | 'ready';

/** Whether a section shows its chart or the same numbers as a table. */
export type SectionView = 'chart' | 'table';

let nextId = 0;

/**
 * One view of the Admin analytics (shown in a tab), with a Chart / Table switch and
 * its loading, error and empty states. The chart or table is projected in;
 * the parent shows one or the other depending on `view`, once `state` is
 * 'ready'. Extra controls (e.g. a sort menu) go in with the
 * `analyticsControls` attribute.
 */
@Component({
  selector: 'app-analytics-section',
  imports: [MatButtonToggleModule, MatProgressBarModule],
  template: `
    <section class="analytics-section" [attr.aria-labelledby]="headingId">
      <div class="analytics-section__header">
        <div>
          <!-- The tab label is the visible heading. -->
          <h3 class="cdk-visually-hidden" [id]="headingId">{{ heading() }}</h3>
          @if (subtitle()) {
            <p class="stats__hint">{{ subtitle() }}</p>
          }
        </div>
        @if (state() === 'ready') {
          <div class="analytics-section__controls">
            <ng-content select="[analyticsControls]" />
            <mat-button-toggle-group
              hideSingleSelectionIndicator
              [value]="view()"
              (change)="view.set($event.value)"
              [attr.aria-label]="'Show ' + heading() + ' as'"
            >
              <mat-button-toggle value="chart">Chart</mat-button-toggle>
              <mat-button-toggle value="table">Table</mat-button-toggle>
            </mat-button-toggle-group>
          </div>
        }
      </div>

      @switch (state()) {
        @case ('loading') {
          <mat-progress-bar mode="indeterminate" [attr.aria-label]="'Loading ' + heading()" />
        }
        @case ('error') {
          <p class="stats__error" role="alert">{{ errorMessage() }}</p>
        }
        @case ('empty') {
          <p class="stats__hint">{{ emptyMessage() }}</p>
        }
      }
      <ng-content />
    </section>
  `,
  styleUrl: '../stats.scss',
})
export class AnalyticsSection {
  readonly heading = input.required<string>();
  readonly subtitle = input<string>();
  readonly state = input.required<SectionState>();
  readonly errorMessage = input("Couldn't load these numbers.");
  readonly emptyMessage = input('Nothing to show yet.');
  readonly view = model<SectionView>('chart');

  protected readonly headingId = `analytics-section-${nextId++}`;
}
