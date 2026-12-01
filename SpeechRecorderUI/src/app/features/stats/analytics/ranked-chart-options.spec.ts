import { chartColors } from './chart-colors';
import { buildRankedBarOptions, rankedTooltip, RankedItem, rankTop } from './ranked-chart-options';
import { formatHoursMinutes } from './format';

const people = (values: number[]): RankedItem[] =>
  values.map((value, i) => ({ name: `Person ${i + 1}`, value }));

describe('ranked chart options', () => {
  it('ranks a single speaker without an "others" bar', () => {
    expect(rankTop(people([30]), 10)).toEqual([{ name: 'Person 1', value: 30, others: 0 }]);
  });

  it('keeps everyone when there are N or fewer, largest first', () => {
    expect(rankTop(people([1, 3, 2]), 10).map((r) => r.value)).toEqual([3, 2, 1]);
    expect(rankTop(people([1, 2, 3]), 3)).toHaveLength(3);
  });

  it('folds everyone after the top N into one bar', () => {
    const rows = rankTop(people([5, 1, 4, 2, 3]), 2);
    expect(rows).toEqual([
      { name: 'Person 1', value: 5, others: 0 },
      { name: 'Person 3', value: 4, others: 0 },
      { name: '+ 3 others', value: 6, others: 3 },
    ]);
    expect(rankTop(people([2, 1]), 1).at(-1)?.name).toBe('+ 1 other');
  });

  it('breaks ties by name', () => {
    const rows = rankTop(
      [
        { name: 'Zed', value: 1 },
        { name: 'Amy', value: 1 },
      ],
      10,
    );
    expect(rows.map((r) => r.name)).toEqual(['Amy', 'Zed']);
  });

  it('shows the share of the total in whole percentages', () => {
    const options = { label: 'Audio', colors: chartColors(), formatValue: formatHoursMinutes };
    const shareOf = 'of all recorded audio';
    const rows = rankTop(people([1, 1, 1]), 10);
    const tooltips = rows.map((row) => rankedTooltip(row, 3, { ...options, shareOf }));
    expect(tooltips[0]).toBe(`<strong>Person 1</strong><br>1s<br>33% ${shareOf}`);
    expect(rankedTooltip(rankTop(people([60]), 10)[0], 60, { ...options, shareOf })).toContain(
      '100%',
    );
    // Without shareOf (reviewers), only the name and value.
    expect(rankedTooltip(rows[0], 3, options)).toBe('<strong>Person 1</strong><br>1s');
  });

  it('mutes the "others" bar and rounds only the far end', () => {
    const rows = rankTop(people([5, 4, 3]), 1);
    const built = buildRankedBarOptions(rows, {
      label: 'Audio',
      colors: chartColors(),
      formatValue: String,
    }) as {
      series: { data: { itemStyle: { color: string; borderRadius: number[] } }[] }[];
      aria: { label: { description: string } };
    };
    const [person, others] = built.series[0].data;
    expect(person.itemStyle.color).toBe(chartColors().reviewed);
    expect(others.itemStyle.color).toBe(chartColors().toRecord);
    expect(person.itemStyle.borderRadius).toEqual([0, 4, 4, 0]);
    expect(built.aria.label.description).toBe('Audio, largest first. Person 1: 5; + 2 others: 7.');
  });
});
