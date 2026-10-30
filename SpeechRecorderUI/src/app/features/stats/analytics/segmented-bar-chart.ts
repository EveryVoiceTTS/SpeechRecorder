import { Component, computed, input } from '@angular/core';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';

import { ProgressStats } from '../../../core/models/usage-stats';
import { chartHeight } from './chart-layout';
import { injectChartColors } from './chart-theme';
import { buildSegmentedBarOptions } from './progress-chart-options';

/**
 * One horizontal bar per language or dataset, split into reviewed /
 * recorded-not-reviewed / still-to-record. Bars share one absolute scale,
 * or are each stretched to 100% with `normalize`.
 */
@Component({
  selector: 'app-segmented-bar-chart',
  imports: [NgxEchartsDirective],
  providers: [
    // Loads ECharts only when a chart is first shown.
    provideEchartsCore({ echarts: () => import('../echarts-setup').then((m) => m.echarts) }),
  ],
  // ECharts sets the aria-label from the options' `aria` description.
  template: `<div echarts role="img" [style.height.px]="height()" [options]="options()"></div>`,
})
export class SegmentedBarChart {
  /** Describes the chart, e.g. "Progress per language". */
  readonly label = input.required<string>();
  readonly rows = input.required<readonly ProgressStats[]>();
  readonly normalize = input(false);

  private readonly colors = injectChartColors();

  protected readonly height = computed(() => chartHeight(this.rows().length));
  protected readonly options = computed(() =>
    buildSegmentedBarOptions(this.rows(), {
      label: this.label(),
      normalize: this.normalize(),
      colors: this.colors(),
    }),
  );
}
