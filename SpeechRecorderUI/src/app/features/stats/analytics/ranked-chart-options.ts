import type { EChartsCoreOption } from 'echarts/core';

import { ChartColors } from './chart-colors';
import {
  BAR_THICKNESS,
  cornerRadius,
  NAME_WIDTH,
  nameAxis,
  tooltipStyle,
  valueAxis,
} from './chart-layout';
import { escapeHtml, formatCount, formatPercent } from './format';

/** One bar of a ranked chart, e.g. a speaker and the seconds they've recorded. */
export interface RankedItem {
  name: string;
  value: number;
}

/** A bar as drawn: a person, or the "+ M others" bar that folds the rest together. */
export interface RankedRow extends RankedItem {
  /** How many people this bar folds together; 0 for a single person. */
  others: number;
}

/** Items from largest to smallest, ties by name. */
export function sortRanked(items: readonly RankedItem[]): RankedItem[] {
  return [...items].sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

/** The top `n` items, largest first, with the rest folded into one "+ M others" row. */
export function rankTop(items: readonly RankedItem[], n: number): RankedRow[] {
  const sorted = sortRanked(items);
  const top = sorted.slice(0, n).map((item) => ({ ...item, others: 0 }));
  const rest = sorted.slice(n);
  if (rest.length === 0) {
    return top;
  }
  return [
    ...top,
    {
      name: `+ ${formatCount(rest.length)} ${rest.length === 1 ? 'other' : 'others'}`,
      value: rest.reduce((sum, item) => sum + item.value, 0),
      others: rest.length,
    },
  ];
}

export interface RankedBarOptions {
  /** Describes the chart, e.g. "Recorded audio per speaker". */
  label: string;
  colors: ChartColors;
  /** Formats a value for labels and tooltips, e.g. as "3h 12m". */
  formatValue: (value: number) => string;
  /**
   * If set, tooltips also show each bar's share of the total, e.g. "of all
   * recorded audio".
   */
  shareOf?: string;
}

/** The tooltip for one bar, as HTML. */
export function rankedTooltip(row: RankedRow, total: number, options: RankedBarOptions): string {
  const lines = [`<strong>${escapeHtml(row.name)}</strong>`, options.formatValue(row.value)];
  if (options.shareOf) {
    lines.push(`${formatPercent(row.value, total)} ${options.shareOf}`);
  }
  return lines.join('<br>');
}

/** A plain-text summary of the chart for screen readers (ECharts `aria`). */
export function describeRanked(
  label: string,
  rows: readonly RankedRow[],
  formatValue: (value: number) => string,
): string {
  if (rows.length === 0) {
    return `${label}: no data.`;
  }
  return `${label}, largest first. ${rows.map((row) => `${row.name}: ${formatValue(row.value)}`).join('; ')}.`;
}

/** ECharts options for a horizontal bar per row, largest first. The "others" bar is muted. */
export function buildRankedBarOptions(
  rows: readonly RankedRow[],
  options: RankedBarOptions,
): EChartsCoreOption {
  const { colors, formatValue, label } = options;
  const total = rows.reduce((sum, row) => sum + row.value, 0);

  return {
    aria: { enabled: true, label: { description: describeRanked(label, rows, formatValue) } },
    animation: false,
    grid: { top: 8, bottom: 24, left: NAME_WIDTH, right: 72 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: colors.toRecord } },
      ...tooltipStyle(colors),
      formatter: (params: { dataIndex: number }[]) =>
        params.length ? rankedTooltip(rows[params[0].dataIndex], total, options) : '',
    },
    xAxis: valueAxis(colors, { axisLabel: { color: colors.mutedText, formatter: formatValue } }),
    yAxis: nameAxis(
      rows.map((row) => row.name),
      colors,
    ),
    series: [
      {
        name: label,
        type: 'bar',
        barMaxWidth: BAR_THICKNESS,
        data: rows.map((row) => ({
          value: row.value,
          itemStyle: {
            color: row.others > 0 ? colors.toRecord : colors.reviewed,
            borderRadius: cornerRadius(false, true),
          },
        })),
        label: {
          show: true,
          position: 'right',
          color: colors.mutedText,
          formatter: ({ value }: { value: number }) => formatValue(value),
        },
      },
    ],
  };
}
