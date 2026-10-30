/**
 * A length of audio for people to read: "45 s", "12 min", or "3.4 h".
 * QUESTION: is one decimal place of hours precise enough for planning a TTS dataset?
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
