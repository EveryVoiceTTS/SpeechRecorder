import {
  escapeHtml,
  formatCount,
  formatCountAndPercent,
  formatHoursMinutes,
  formatPercent,
} from './format';

describe('analytics formatting', () => {
  it('formats counts with thousands separators and no fractions', () => {
    expect(formatCount(1234567)).toBe((1234567).toLocaleString());
    expect(formatCount(2.6)).toBe('3');
  });

  it('formats percentages without float artefacts, and 0% of nothing', () => {
    expect(formatPercent(1, 3)).toBe('33%');
    expect(formatPercent(2, 3)).toBe('67%');
    expect(formatPercent(0, 0)).toBe('0%');
  });

  it('formats a count with its percentage', () => {
    expect(formatCountAndPercent(21, 312)).toBe('21 (7%)');
    expect(formatCountAndPercent(0, 0)).toBe('0 (0%)');
  });

  it('formats durations as hours and minutes', () => {
    expect(formatHoursMinutes(0)).toBe('0s');
    expect(formatHoursMinutes(3.34)).toBe('3s');
    expect(formatHoursMinutes(59.6)).toBe('1m');
    expect(formatHoursMinutes(45 * 60)).toBe('45m');
    expect(formatHoursMinutes(3 * 3600 + 32 * 60 + 10)).toBe('3h 32m');
    expect(formatHoursMinutes(2 * 3600)).toBe('2h 0m');
  });

  it('escapes HTML', () => {
    expect(escapeHtml(`<b>"Tom's" & co</b>`)).toBe(
      '&lt;b&gt;&quot;Tom&#39;s&quot; &amp; co&lt;/b&gt;',
    );
  });
});
