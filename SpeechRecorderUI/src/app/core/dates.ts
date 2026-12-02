/**
 * Day boundaries in the browser's own time zone, for filters that let people
 * pick days ("recorded between 3 and 5 December"). A range covers from the
 * start of its first day to the start of the day after its last one.
 */
export function startOfDay(day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate());
}

export function startOfNextDay(day: Date): Date {
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
}
