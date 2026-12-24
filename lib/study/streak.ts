import { addDays, type Day } from "./dates";

/** One day on which the student finished a review. */
export type StudyDay = { day: Day; cards: number; correct: number };

/**
 * Days in a row ending today, or yesterday when today's review is not done yet (the streak is
 * still alive until the day is over).
 */
export function currentStreak(
  days: readonly StudyDay[],
  today: Day,
): { current: number; doneToday: boolean; best: number } {
  const set = new Set(days.filter((d) => d.cards > 0).map((d) => d.day));
  const doneToday = set.has(today);
  let current = 0;
  for (
    let day = doneToday ? today : addDays(today, -1);
    set.has(day);
    day = addDays(day, -1)
  )
    current++;

  let best = 0;
  for (const day of set) {
    if (set.has(addDays(day, -1))) continue; // Not the start of a run.
    let run = 0;
    for (let d = day; set.has(d); d = addDays(d, 1)) run++;
    best = Math.max(best, run);
  }
  return { current, doneToday, best };
}
