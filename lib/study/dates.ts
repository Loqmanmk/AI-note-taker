/**
 * Calendar days as "YYYY-MM-DD" strings in the student's own time zone. Study days, due dates and
 * exam dates are whole days, so they are compared as days, never as instants.
 */
export type Day = string;

/** Today (or the given moment) as the student's local calendar day. */
export function toDay(date: Date = new Date()): Day {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function utc(day: Day): number {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(day: Day, days: number): Day {
  return new Date(utc(day) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: Day, b: Day): number {
  return Math.round((utc(b) - utc(a)) / 86_400_000);
}

/** Whether a string is a real calendar day in "YYYY-MM-DD" form (rejects 2026-02-30). */
export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return new Date(utc(value)).toISOString().slice(0, 10) === value;
}

/** A Day as a Date at local noon, for formatting with the student's locale. */
export function dayToDate(day: Day): Date {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}
