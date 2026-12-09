/**
 * A length of audio for people to read: "45 s", "12 min", or "3.4 h".
 * One decimal place of hours is enough for a speaker's own progress (decided
 * 2026-12-09); exports give exact durations.
 */
export function formatDuration(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 60) {
    return `${Math.round(seconds)} s`;
  }
  const minutes = seconds / 60;
  if (minutes < 60) {
    return `${Math.round(minutes)} min`;
  }
  return `${(minutes / 60).toFixed(1)} h`;
}
