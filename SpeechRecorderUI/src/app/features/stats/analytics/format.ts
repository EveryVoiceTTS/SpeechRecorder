// Number formatting shared by the Admin analytics charts, tooltips and tables.

const counts = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });

/** A whole number with thousands separators, e.g. "1,234". */
export function formatCount(value: number): string {
  return counts.format(Math.round(value));
}

/** `part` as a whole-number percentage of `whole`, or 0 when `whole` is 0. */
export function percentOf(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 100) : 0;
}

/** e.g. "68%". */
export function formatPercent(part: number, whole: number): string {
  return `${percentOf(part, whole)}%`;
}

/** A count with its percentage of `whole`, e.g. "21 (7%)". */
export function formatCountAndPercent(part: number, whole: number): string {
  return `${formatCount(part)} (${formatPercent(part, whole)})`;
}

/**
 * A length of audio as hours and minutes, e.g. "3h 32m", "45m", or "12s" when
 * it's under a minute.
 */
export function formatHoursMinutes(seconds: number): string {
  const totalSeconds = Math.round(seconds);
  if (totalSeconds < 60) {
    return `${totalSeconds}s`;
  }
  const totalMinutes = Math.round(totalSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours === 0 ? `${minutes}m` : `${formatCount(hours)}h ${minutes}m`;
}

/** Makes text from the database safe to put in an ECharts tooltip, which is HTML. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
