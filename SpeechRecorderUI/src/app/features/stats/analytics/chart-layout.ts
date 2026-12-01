// Sizes shared by the horizontal bar charts, so they line up on the page.
import { ChartColors } from './chart-colors';

/** Maximum thickness of a bar. */
export const BAR_THICKNESS = 24;
/** Height of each row, including the space between bars. */
export const ROW_HEIGHT = 40;
/** Room for the category names on the left; longer names are truncated. */
export const NAME_WIDTH = 140;
/** Rounded corners on the outer ends of a bar only. */
export const CORNER_RADIUS = 4;

/** How tall a chart with this many rows should be, in pixels. */
export function chartHeight(rows: number): number {
  return Math.max(rows, 1) * ROW_HEIGHT + 32;
}

/** Corners for one bar segment, as [top-left, top-right, bottom-right, bottom-left]. */
export function cornerRadius(isFirst: boolean, isLast: boolean): number[] {
  const r = CORNER_RADIUS;
  return [isFirst ? r : 0, isLast ? r : 0, isLast ? r : 0, isFirst ? r : 0];
}

/** A quiet category axis (the names): no line, ticks or gridlines; long names truncated. */
export function nameAxis(names: string[], colors: ChartColors) {
  return {
    type: 'category',
    data: names,
    // ECharts draws the first category at the bottom; list from the top instead.
    inverse: true,
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { show: false },
    axisLabel: {
      color: colors.text,
      width: NAME_WIDTH - 12,
      overflow: 'truncate',
      ellipsis: '…',
    },
  };
}

/** A recessive value axis with hairline gridlines. */
export function valueAxis(colors: ChartColors, extra: Record<string, unknown> = {}) {
  return {
    type: 'value',
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { color: colors.mutedText },
    splitLine: { lineStyle: { color: colors.gridLine, width: 1 } },
    ...extra,
  };
}

/** Tooltip box in the theme's colours rather than ECharts' defaults. */
export function tooltipStyle(colors: ChartColors) {
  return {
    backgroundColor: colors.tooltip,
    borderColor: colors.gridLine,
    borderWidth: 1,
    textStyle: { color: colors.text },
  };
}
