import type { EChartsCoreOption } from 'echarts/core';

import { ProgressStats } from '../../../core/models/usage-stats';
import { ChartColors } from './chart-colors';
import {
  BAR_THICKNESS,
  cornerRadius,
  NAME_WIDTH,
  nameAxis,
  tooltipStyle,
  valueAxis,
} from './chart-layout';
import { escapeHtml, formatCount, formatHoursMinutes, formatPercent } from './format';

/** The ways the language and dataset charts can be sorted. */
export type ProgressSort = 'name' | 'least-reviewed' | 'largest-backlog';

/** The three parts of a progress bar, left to right, as prompt counts. */
export interface ProgressSegments {
  reviewed: number;
  /** Recorded but not yet reviewed. */
  recordedOnly: number;
  toRecord: number;
}

/** Labels for the segments, in order; also used by the shared legend. */
// "Reviewed and validated" counts only clips a reviewer marked valid.
export const SEGMENT_LABELS = [
  'Reviewed and validated',
  'Recorded, not yet reviewed',
  'Still to record',
];

export function segmentsOf(row: ProgressStats): ProgressSegments {
  return {
    reviewed: row.reviewed,
    // Never negative, even if the database's numbers were ever inconsistent.
    recordedOnly: Math.max(row.recorded - row.reviewed, 0),
    toRecord: Math.max(row.available - row.recorded, 0),
  };
}

/** A copy of `rows` in the chosen order. Ties are broken by name. */
export function sortProgress(rows: readonly ProgressStats[], sort: ProgressSort): ProgressStats[] {
  const byName = (a: ProgressStats, b: ProgressStats) => a.name.localeCompare(b.name);
  const reviewedShare = (row: ProgressStats) =>
    row.available > 0 ? row.reviewed / row.available : 0;
  const backlog = (row: ProgressStats) => segmentsOf(row).recordedOnly;

  return [...rows].sort((a, b) => {
    switch (sort) {
      case 'least-reviewed':
        return reviewedShare(a) - reviewedShare(b) || byName(a, b);
      case 'largest-backlog':
        return backlog(b) - backlog(a) || byName(a, b);
      default:
        return byName(a, b);
    }
  });
}

/** Totals across rows, for the summary tiles. Each prompt has one language, so the sums are exact. */
export function progressTotals(rows: readonly ProgressStats[]) {
  return rows.reduce(
    (total, row) => ({
      available: total.available + row.available,
      recorded: total.recorded + row.recorded,
      reviewed: total.reviewed + row.reviewed,
      reviewedSeconds: total.reviewedSeconds + row.reviewedSeconds,
    }),
    { available: 0, recorded: 0, reviewed: 0, reviewedSeconds: 0 },
  );
}

/** The label at the end of a bar: the available count, or "N% validated" when normalized. */
export function endLabel(row: ProgressStats, normalize: boolean): string {
  return normalize
    ? `${formatPercent(row.reviewed, row.available)} validated`
    : formatCount(row.available);
}

/** The tooltip for one row, as HTML. Always shows real counts, even when normalized. */
export function progressTooltip(row: ProgressStats): string {
  return [
    `<strong>${escapeHtml(row.name)}</strong>`,
    `Available prompts: ${formatCount(row.available)}`,
    `Recorded: ${formatCount(row.recorded)} (${formatPercent(row.recorded, row.available)}) · ` +
      formatHoursMinutes(row.recordedSeconds),
    `Reviewed and validated: ${formatCount(row.reviewed)} (${formatPercent(row.reviewed, row.available)}) · ` +
      formatHoursMinutes(row.reviewedSeconds),
  ].join('<br>');
}

/** A plain-text summary of the chart for screen readers (ECharts `aria`). */
export function describeProgress(label: string, rows: readonly ProgressStats[]): string {
  if (rows.length === 0) {
    return `${label}: no data.`;
  }
  const parts = rows.map(
    (row) =>
      `${row.name}: ${formatCount(row.reviewed)} validated, ` +
      `${formatCount(row.recorded)} recorded, of ${formatCount(row.available)} available prompts`,
  );
  return `${label}. ${parts.join('; ')}.`;
}

export interface SegmentedBarOptions {
  /** Describes the chart, e.g. "Progress per language". */
  label: string;
  /** Stretch every bar to 100% so rows of different sizes compare by progress. */
  normalize: boolean;
  colors: ChartColors;
}

/**
 * ECharts options for a horizontal bar per row, split into reviewed /
 * recorded-not-reviewed / still-to-record. Bars share one absolute scale
 * unless `normalize` is set.
 */
export function buildSegmentedBarOptions(
  rows: readonly ProgressStats[],
  { label, normalize, colors }: SegmentedBarOptions,
): EChartsCoreOption {
  const segments = rows.map(segmentsOf);
  const scale = (row: ProgressStats, value: number) =>
    normalize ? (row.available > 0 ? (value / row.available) * 100 : 0) : value;

  // Each row's segment values, left to right, scaled.
  const values = rows.map((row, i) => [
    scale(row, segments[i].reviewed),
    scale(row, segments[i].recordedOnly),
    scale(row, segments[i].toRecord),
  ]);

  const segmentSeries = [colors.reviewed, colors.recorded, colors.toRecord].map(
    (color, segment) => ({
      name: SEGMENT_LABELS[segment],
      type: 'bar',
      stack: 'progress',
      barMaxWidth: BAR_THICKNESS,
      color,
      data: values.map((rowValues) => {
        const nonZero = rowValues.flatMap((value, j) => (value > 0 ? [j] : []));
        return {
          value: rowValues[segment],
          itemStyle: {
            color,
            // The 2px gap between segments: a 1px border on each side, in the
            // background colour.
            borderColor: colors.surface,
            borderWidth: 1,
            borderRadius: cornerRadius(segment === nonZero[0], segment === nonZero.at(-1)),
          },
        };
      }),
    }),
  );

  // An empty segment at the end of each bar that carries the end label.
  const labelSeries = {
    name: 'label',
    type: 'bar',
    stack: 'progress',
    silent: true,
    data: rows.map(() => 0),
    label: {
      show: true,
      position: 'right',
      color: colors.mutedText,
      formatter: ({ dataIndex }: { dataIndex: number }) => endLabel(rows[dataIndex], normalize),
    },
  };

  return {
    aria: { enabled: true, label: { description: describeProgress(label, rows) } },
    animation: false,
    grid: { top: 8, bottom: 24, left: NAME_WIDTH, right: normalize ? 112 : 64 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: colors.toRecord } },
      ...tooltipStyle(colors),
      formatter: (params: { dataIndex: number }[]) =>
        params.length ? progressTooltip(rows[params[0].dataIndex]) : '',
    },
    xAxis: valueAxis(
      colors,
      normalize ? { max: 100, axisLabel: { color: colors.mutedText, formatter: '{value}%' } } : {},
    ),
    yAxis: nameAxis(
      rows.map((row) => row.name),
      colors,
    ),
    series: [...segmentSeries, labelSeries],
  };
}
