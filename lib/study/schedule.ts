import type { Card } from "./cards";
import { addDays, daysBetween, type Day } from "./dates";

/** What the student showed on one card, kept between sessions. */
export type ReviewState = {
  cardKey: string;
  classId: string;
  /** The day the card should come back. */
  due: Day;
  /** Days until it comes back after a right answer; 0 before the first one. */
  interval: number;
  /** How quickly the interval grows (1.3 to 3.0). */
  ease: number;
  /** Right answers in a row. */
  reps: number;
  lapses: number;
  lastResult: "right" | "wrong" | null;
  lastReviewed: Day | null;
  /** When this state was last changed (ISO), to keep the newest copy when syncing. */
  updatedAt: string;
};

export const MIN_EASE = 1.3;
export const MAX_EASE = 3.0;
const START_EASE = 2.5;
const MAX_INTERVAL = 365;

/**
 * Spaced repetition (a simple form of SM-2): a right answer brings the card back after 1, then 3
 * days, then longer and longer; a wrong answer brings it back tomorrow and makes it come more often.
 */
export function applyAnswer(
  previous: ReviewState | undefined,
  card: Pick<Card, "key" | "classId">,
  correct: boolean,
  today: Day,
  now: Date = new Date(),
): ReviewState {
  const ease = previous?.ease ?? START_EASE;
  const reps = previous?.reps ?? 0;
  if (!correct) {
    return {
      cardKey: card.key,
      classId: card.classId,
      due: addDays(today, 1),
      interval: 1,
      ease: Math.max(MIN_EASE, Math.round((ease - 0.2) * 100) / 100),
      reps: 0,
      lapses: (previous?.lapses ?? 0) + 1,
      lastResult: "wrong",
      lastReviewed: today,
      updatedAt: now.toISOString(),
    };
  }
  const interval =
    reps === 0
      ? 1
      : reps === 1
        ? 3
        : Math.min(MAX_INTERVAL, Math.round((previous?.interval ?? 3) * ease));
  return {
    cardKey: card.key,
    classId: card.classId,
    due: addDays(today, interval),
    interval,
    ease: Math.min(MAX_EASE, Math.round((ease + 0.1) * 100) / 100),
    reps: reps + 1,
    lapses: previous?.lapses ?? 0,
    lastResult: "right",
    lastReviewed: today,
    updatedAt: now.toISOString(),
  };
}

export type SessionOptions = {
  /** Cards in a session; about 30 seconds each, so 10 is about five minutes. */
  size?: number;
  /** Cards seen for the first time, at most, in one session. */
  newPerSession?: number;
};

/**
 * Today's review: cards that are due (the most overdue and the weakest first), then a few new
 * cards from the newest classes, quiz questions before key terms.
 */
export function pickDailySession(
  cards: Card[],
  states: ReadonlyMap<string, ReviewState>,
  today: Day,
  { size = 10, newPerSession = 5 }: SessionOptions = {},
): Card[] {
  const due = cards
    .filter((c) => {
      const s = states.get(c.key);
      return s !== undefined && s.due <= today && s.lastReviewed !== today;
    })
    .sort((a, b) => {
      const sa = states.get(a.key)!;
      const sb = states.get(b.key)!;
      return (
        daysBetween(sb.due, today) - daysBetween(sa.due, today) ||
        sa.ease - sb.ease
      );
    });
  // Cards come from classes listed newest first, so new cards follow that order.
  const fresh = cards
    .filter((c) => !states.has(c.key))
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "quiz" ? -1 : 1));
  // A student with nothing due yet (the first days) can take a full session of new cards.
  const newTake = Math.min(
    due.length === 0 ? size : newPerSession,
    fresh.length,
  );
  const dueTake = Math.min(due.length, size - newTake);
  // If few cards are due, new cards fill the rest of the session, within the limit.
  const extraNew = Math.min(
    fresh.length - newTake,
    Math.max(0, size - dueTake - newTake),
    Math.max(0, newPerSession - newTake),
  );
  return [...due.slice(0, dueTake), ...fresh.slice(0, newTake + extraNew)];
}

/** Practice on chosen cards (a weak topic, a day of the exam plan), the weakest first. */
export function pickPractice(
  cards: Card[],
  states: ReadonlyMap<string, ReviewState>,
  size = 10,
): Card[] {
  const score = (c: Card) => {
    const s = states.get(c.key);
    if (!s) return 0;
    return s.lastResult === "wrong" ? -1 : s.interval;
  };
  return [...cards].sort((a, b) => score(a) - score(b)).slice(0, size);
}
