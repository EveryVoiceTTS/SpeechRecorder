import { formatDuration } from './format-duration';

describe('formatDuration', () => {
  it('uses seconds, minutes, or hours depending on the length', () => {
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(45_400)).toBe('45 s');
    expect(formatDuration(12 * 60_000 + 20_000)).toBe('12 min');
    expect(formatDuration(3.44 * 3_600_000)).toBe('3.4 h');
  });
});
