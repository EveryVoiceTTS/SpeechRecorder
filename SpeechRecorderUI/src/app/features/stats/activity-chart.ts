import { DOCUMENT } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import type { EChartsCoreOption } from 'echarts/core';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';

import { resolveColor } from './analytics/chart-theme';

/** One line or set of bars in an activity chart, with one value per day. */
export interface ChartSeries {
  name: string;
  values: readonly number[];
  kind: 'bar' | 'line';
  /** The theme colour to draw it in, e.g. '--mat-sys-primary'. */
  colorToken: string;
}

/**
 * A chart of daily activity (bars, stacked, and lines), drawn with Apache
 * ECharts. Screen readers get a table of the same numbers instead.
 */
@Component({
  selector: 'app-activity-chart',
  imports: [NgxEchartsDirective],
  providers: [
    // Loads ECharts only when a chart is first shown.
    provideEchartsCore({ echarts: () => import('./echarts-setup').then((m) => m.echarts) }),
  ],
  template: `
    <div echarts class="activity-chart" aria-hidden="true" [options]="options()"></div>
    <table class="cdk-visually-hidden">
      <caption>
        {{
          label()
        }}
      </caption>
      <thead>
        <tr>
          <th scope="col">Day</th>
          @for (item of series(); track item.name) {
            <th scope="col">{{ item.name }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (day of dayLabels(); track $index; let i = $index) {
          <tr>
            <th scope="row">{{ day }}</th>
            @for (item of series(); track item.name) {
              <td>{{ item.values[i] }}</td>
            }
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    .activity-chart {
      height: 18rem;
    }
  `,
})
export class ActivityChart {
  /** Describes the chart, e.g. "Clips recorded per day, last 30 days". */
  readonly label = input.required<string>();
  /** Days as YYYY-MM-DD, oldest first. */
  readonly days = input.required<readonly string[]>();
  readonly series = input.required<readonly ChartSeries[]>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);
  /** Theme colours, read once the chart is on the page. */
  private readonly colors = signal<Record<string, string>>({});

  protected readonly dayLabels = computed(() =>
    this.days().map((day) =>
      new Date(`${day}T00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    ),
  );

  protected readonly options = computed<EChartsCoreOption>(() => {
    const colors = this.colors();
    // Empty until the colours are read; ECharts then uses its defaults.
    const textColor = colors['--mat-sys-on-surface-variant'] || undefined;
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0, textStyle: { color: textColor } },
      grid: { top: 16, left: 40, right: 16, bottom: 48 },
      xAxis: { type: 'category', data: this.dayLabels(), axisLabel: { color: textColor } },
      yAxis: { type: 'value', minInterval: 1, axisLabel: { color: textColor } },
      series: this.series().map((item) => ({
        name: item.name,
        type: item.kind,
        data: item.values,
        stack: item.kind === 'bar' ? 'bars' : undefined,
        color: colors[item.colorToken] || undefined,
      })),
    };
  });

  constructor() {
    afterNextRender(() => {
      const tokens = [
        '--mat-sys-on-surface-variant',
        ...this.series().map((item) => item.colorToken),
      ];
      this.colors.set(
        Object.fromEntries(
          tokens.map((token) => [
            token,
            resolveColor(this.document, this.host.nativeElement, token),
          ]),
        ),
      );
    });
  }
}
