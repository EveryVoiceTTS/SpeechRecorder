import { Component, computed, input } from '@angular/core';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';

import { chartHeight } from './chart-layout';
import { injectChartColors } from './chart-theme';
import { buildRankedBarOptions, RankedItem, rankTop } from './ranked-chart-options';

/**
 * One horizontal bar per person, largest first. Only the top `topN` get their
 * own bar; the rest are folded into one muted "+ M others" bar.
 */
@Component({
  selector: 'app-ranked-bar-chart',
  imports: [NgxEchartsDirective],
  providers: [
    provideEchartsCore({ echarts: () => import('../echarts-setup').then((m) => m.echarts) }),
  ],
  template: `<div echarts role="img" [style.height.px]="height()" [options]="options()"></div>`,
})
export class RankedBarChart {
  /** Describes the chart, e.g. "Recorded audio per speaker". */
  readonly label = input.required<string>();
  readonly items = input.required<readonly RankedItem[]>();
  /** How many people get their own bar. */
  readonly topN = input(10);
  /** Formats a value for labels and tooltips. */
  readonly formatValue = input.required<(value: number) => string>();
  /** If set, tooltips show each bar's share of the total, e.g. "of all recorded audio". */
  readonly shareOf = input<string>();

  private readonly colors = injectChartColors();
  private readonly rows = computed(() => rankTop(this.items(), this.topN()));

  protected readonly height = computed(() => chartHeight(this.rows().length));
  protected readonly options = computed(() =>
    buildRankedBarOptions(this.rows(), {
      label: this.label(),
      colors: this.colors(),
      formatValue: this.formatValue(),
      shareOf: this.shareOf(),
    }),
  );
}
