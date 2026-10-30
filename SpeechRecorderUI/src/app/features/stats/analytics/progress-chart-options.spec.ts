import { ProgressStats } from '../../../core/models/usage-stats';
import { chartColors } from './chart-colors';
import {
  buildSegmentedBarOptions,
  describeProgress,
  endLabel,
  progressTooltip,
  progressTotals,
  segmentsOf,
  sortProgress,
} from './progress-chart-options';

function row(overrides: Partial<ProgressStats>): ProgressStats {
  return {
    id: 'x',
    name: 'X',
    available: 0,
    recorded: 0,
    reviewed: 0,
    recordedSeconds: 0,
    reviewedSeconds: 0,
    ...overrides,
  };
}

interface Series {
  name: string;
  data: ({ value: number; itemStyle: { borderRadius: number[] } } | number)[];
}

function seriesOf(rows: ProgressStats[], normalize = false): Series[] {
  const options = buildSegmentedBarOptions(rows, {
    label: 'Progress',
    normalize,
    colors: chartColors(),
  }) as { series: Series[] };
  return options.series;
}

const valuesOf = (series: Series[], rowIndex: number) =>
  series.slice(0, 3).map((s) => (s.data[rowIndex] as { value: number }).value);

describe('progress chart options', () => {
  const gitxsan = row({
    id: 'git',
    name: 'Gitxsan',
    available: 1200,
    recorded: 300,
    reviewed: 100,
    recordedSeconds: 3 * 3600 + 32 * 60,
    reviewedSeconds: 3600,
  });

  it('splits a row into reviewed, recorded-not-reviewed and still-to-record', () => {
    expect(segmentsOf(gitxsan)).toEqual({ reviewed: 100, recordedOnly: 200, toRecord: 900 });
    expect(valuesOf(seriesOf([gitxsan]), 0)).toEqual([100, 200, 900]);
  });

  it('stretches every bar to 100% when normalized', () => {
    const small = row({ name: 'Small', available: 4, recorded: 2, reviewed: 1 });
    const series = seriesOf([gitxsan, small], true);
    expect(valuesOf(series, 0).map(Math.round)).toEqual([8, 17, 75]);
    expect(valuesOf(series, 1)).toEqual([25, 25, 50]);
  });

  it('handles zero reviewed, zero recorded and zero available without NaN', () => {
    const none = row({ available: 0 });
    const unrecorded = row({ available: 10 });
    const unreviewed = row({ available: 10, recorded: 4 });
    for (const normalize of [false, true]) {
      const series = seriesOf([none, unrecorded, unreviewed], normalize);
      const all = [0, 1, 2].flatMap((i) => valuesOf(series, i));
      expect(all.every(Number.isFinite)).toBe(true);
    }
    expect(valuesOf(seriesOf([unreviewed]), 0)).toEqual([0, 4, 6]);
    expect(endLabel(none, true)).toBe('0% validated');
    expect(endLabel(none, false)).toBe('0');
    expect(progressTooltip(none)).toContain('Recorded: 0 (0%) · 0s');
  });

  it('rounds only the outer ends of the non-empty segments', () => {
    const series = seriesOf([row({ available: 10, recorded: 4, reviewed: 0 })]);
    const radius = series
      .slice(0, 3)
      .map((s) => (s.data[0] as { itemStyle: { borderRadius: number[] } }).itemStyle.borderRadius);
    expect(radius).toEqual([
      [0, 0, 0, 0],
      [4, 0, 0, 4],
      [0, 4, 4, 0],
    ]);
  });

  it('labels each bar with its available count, or its reviewed share when normalized', () => {
    expect(endLabel(gitxsan, false)).toBe((1200).toLocaleString());
    expect(endLabel(gitxsan, true)).toBe('8% validated');
  });

  it('shows real counts and durations in the tooltip, escaping the name', () => {
    const tooltip = progressTooltip({ ...gitxsan, name: '<Gitxsan>' });
    expect(tooltip).toContain('&lt;Gitxsan&gt;');
    expect(tooltip).toContain(`Available prompts: ${(1200).toLocaleString()}`);
    expect(tooltip).toContain('Recorded: 300 (25%) · 3h 32m');
    expect(tooltip).toContain('Reviewed and validated: 100 (8%) · 1h 0m');
  });

  it('sorts by name, least reviewed, or largest backlog', () => {
    const a = row({ name: 'Alpha', available: 10, recorded: 9, reviewed: 8 });
    const b = row({ name: 'Bravo', available: 10, recorded: 6, reviewed: 1 });
    const c = row({ name: 'Charlie', available: 0 });
    const names = (rows: ProgressStats[]) => rows.map((r) => r.name);
    expect(names(sortProgress([c, b, a], 'name'))).toEqual(['Alpha', 'Bravo', 'Charlie']);
    expect(names(sortProgress([a, b, c], 'least-reviewed'))).toEqual(['Charlie', 'Bravo', 'Alpha']);
    expect(names(sortProgress([a, c, b], 'largest-backlog'))).toEqual([
      'Bravo',
      'Alpha',
      'Charlie',
    ]);
  });

  it('adds up totals for the summary tiles', () => {
    expect(progressTotals([gitxsan, row({ available: 5, recorded: 1, reviewed: 1 })])).toEqual({
      available: 1205,
      recorded: 301,
      reviewed: 101,
      reviewedSeconds: 3600,
    });
    expect(progressTotals([])).toEqual({
      available: 0,
      recorded: 0,
      reviewed: 0,
      reviewedSeconds: 0,
    });
  });

  it('describes the chart for screen readers', () => {
    expect(describeProgress('Progress per language', [gitxsan])).toBe(
      `Progress per language. Gitxsan: 100 validated, 300 recorded, of ${(1200).toLocaleString()} available prompts.`,
    );
    expect(describeProgress('Progress per language', [])).toBe('Progress per language: no data.');
  });
});
