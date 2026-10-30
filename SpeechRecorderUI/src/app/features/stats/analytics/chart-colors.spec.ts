import { chartColors, withAlpha } from './chart-colors';

describe('chart colours', () => {
  it('uses one hue at three strengths', () => {
    const colors = chartColors({ primary: 'rgb(10, 20, 30)' });
    expect(colors.reviewed).toBe('rgb(10, 20, 30)');
    expect(colors.recorded).toBe('rgba(10, 20, 30, 0.5)');
    expect(colors.toRecord).toBe('rgba(10, 20, 30, 0.14)');
  });

  it('falls back to defaults for colours it could not read', () => {
    expect(chartColors({ primary: '' }).reviewed).toMatch(/^rgb\(/);
  });

  it('leaves colour formats it does not know alone', () => {
    expect(withAlpha('#336699', 0.5)).toBe('#336699');
    expect(withAlpha('rgba(1, 2, 3, 1)', 0.5)).toBe('rgba(1, 2, 3, 0.5)');
  });
});
