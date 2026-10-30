/**
 * The colours the Admin analytics charts use: one hue (the theme's primary)
 * at three strengths, plus the theme's text, gridline and surface colours.
 * Text is never drawn in a series colour.
 */
export interface ChartColors {
  /** Solid: reviewed prompts, and the bars of the ranked charts. */
  reviewed: string;
  /** About half strength: recorded, not yet reviewed. */
  recorded: string;
  /** Faint: still to record, and the "+ M others" bar. */
  toRecord: string;
  text: string;
  mutedText: string;
  gridLine: string;
  /** The card background, used for the gap between bar segments. */
  surface: string;
  /** Tooltip background. */
  tooltip: string;
}

/** The theme colours a chart needs, as `--mat-sys-*` tokens. */
export const CHART_COLOR_TOKENS = {
  primary: '--mat-sys-primary',
  text: '--mat-sys-on-surface',
  mutedText: '--mat-sys-on-surface-variant',
  gridLine: '--mat-sys-outline-variant',
  surface: '--mat-sys-surface',
  tooltip: '--mat-sys-surface-container-high',
} as const;

export type ChartColorToken = keyof typeof CHART_COLOR_TOKENS;

/** Used until the theme's colours have been read (and in unit tests). */
const FALLBACK: Record<ChartColorToken, string> = {
  primary: 'rgb(0, 93, 182)',
  text: 'rgb(26, 27, 31)',
  mutedText: 'rgb(68, 71, 78)',
  gridLine: 'rgb(196, 198, 208)',
  surface: 'rgb(255, 255, 255)',
  tooltip: 'rgb(255, 255, 255)',
};

/** Builds the chart colours from resolved theme colours, e.g. "rgb(0, 93, 182)". */
export function chartColors(resolved: Partial<Record<ChartColorToken, string>> = {}): ChartColors {
  const color = (token: ChartColorToken) => resolved[token] || FALLBACK[token];
  const primary = color('primary');
  return {
    reviewed: primary,
    recorded: withAlpha(primary, 0.5),
    toRecord: withAlpha(primary, 0.14),
    text: color('text'),
    mutedText: color('mutedText'),
    gridLine: color('gridLine'),
    surface: color('surface'),
    tooltip: color('tooltip'),
  };
}

/** "rgb(1, 2, 3)" at the given opacity, as "rgba(1, 2, 3, 0.5)". Other formats are returned as they are. */
export function withAlpha(color: string, alpha: number): string {
  const match = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(color);
  return match ? `rgba(${match[1]}, ${match[2]}, ${match[3]}, ${alpha})` : color;
}
