import { addDays, daysBetween, type Day } from "./dates";
import type { TopicReadiness } from "./readiness";

export type PlanDay = {
  day: Day;
  /** learn: topics to work on; review: the last day, weak and key topics again; exam: the exam itself. */
  kind: "learn" | "review" | "exam";
  topics: TopicReadiness[];
};

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;
const MAX_TOPICS_PER_DAY = 3;

/**
 * A day-by-day plan from today to the exam: every topic gets a day, the most important and the
 * least known first; spare days go back over the weakest topics; the day before the exam reviews
 * the key and weak topics. Empty when the exam has passed.
 */
export function buildExamPlan(
  topics: TopicReadiness[],
  today: Day,
  examDate: Day,
): PlanDay[] {
  const daysLeft = daysBetween(today, examDate);
  if (daysLeft < 0) return [];
  const exam: PlanDay = { day: examDate, kind: "exam", topics: [] };
  if (daysLeft === 0 || topics.length === 0) return [exam];

  const ordered = [...topics].sort(
    (a, b) =>
      PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
      // Within a priority, topics seen in past papers come first.
      b.papers - a.papers ||
      a.mastery - b.mastery,
  );
  const weakestFirst = [...topics].sort((a, b) => a.mastery - b.mastery);
  const keyAndWeak = [
    ...new Set([
      ...ordered.filter((t) => t.priority === "high"),
      ...weakestFirst,
    ]),
  ].slice(0, MAX_TOPICS_PER_DAY);

  const hasReviewDay = daysLeft >= 2;
  const learnDays = hasReviewDay ? daysLeft - 1 : daysLeft;
  const perDay = Math.min(
    MAX_TOPICS_PER_DAY,
    Math.max(1, Math.ceil(ordered.length / learnDays)),
  );

  const days: PlanDay[] = [];
  let next = 0;
  for (let i = 0; i < learnDays; i++) {
    let dayTopics: TopicReadiness[];
    if (next < ordered.length) {
      dayTopics = ordered.slice(next, next + perDay);
      next += perDay;
    } else {
      // Everything has had a day: spare days go back over the weakest topics, in turn.
      const start =
        (((i * perDay) % weakestFirst.length) + weakestFirst.length) %
        weakestFirst.length;
      dayTopics = [...weakestFirst, ...weakestFirst].slice(
        start,
        start + Math.min(perDay, weakestFirst.length),
      );
    }
    days.push({ day: addDays(today, i), kind: "learn", topics: dayTopics });
  }
  if (hasReviewDay)
    days.push({
      day: addDays(examDate, -1),
      kind: "review",
      topics: keyAndWeak,
    });
  days.push(exam);
  return days;
}
