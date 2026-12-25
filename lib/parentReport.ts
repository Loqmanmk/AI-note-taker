import type { SavedClass } from "./schema";
import {
  addDays,
  currentStreak,
  daysBetween,
  groupBySubject,
  subjectReadiness,
  type Day,
  type ReviewState,
  type StudyDay,
} from "./study";

export const PARENT_LINKS_TABLE = "parent_links";

/** What a parent sees: effort and progress, never the notes, recordings or answers themselves. */
export type ParentReport = {
  week: { from: Day; to: Day };
  /** Classes recorded this week (Monday to today). */
  classes: number;
  minutesRecorded: number;
  subjectsThisWeek: string[];
  /** Days this week with a finished review. */
  reviewDays: number;
  cardsReviewed: number;
  /** Share of right answers this week, 0 to 100; null without reviews. */
  accuracy: number | null;
  streak: number;
  subjects: {
    name: string;
    readiness: number;
    weakTopics: string[];
    exam: { date: Day; daysLeft: number } | null;
  }[];
};

export type ReportInput = {
  classes: SavedClass[];
  /** Recording lengths of classes, with when they were sent. */
  usage: { createdAt: string; seconds: number }[];
  days: StudyDay[];
  states: ReadonlyMap<string, ReviewState>;
  exams: { subjectKey: string; examDate: Day }[];
  today: Day;
  /** Turns a moment into the student's calendar day. */
  dayOf: (iso: string) => Day;
};

/** Monday of the week a day is in. */
export function weekStart(day: Day): Day {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay(); // 0 = Sunday
  return addDays(day, -((weekday + 6) % 7));
}

/** The student's calendar day in Morocco, whatever the server's own time zone. */
export function moroccoDay(iso: string | Date = new Date()): Day {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Casablanca",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(typeof iso === "string" ? new Date(iso) : iso) as Day;
}

export function buildParentReport({
  classes,
  usage,
  days,
  states,
  exams,
  today,
  dayOf,
}: ReportInput): ParentReport {
  const from = weekStart(today);
  const inWeek = (day: Day) => day >= from && day <= today;
  const weekClasses = classes.filter((c) => !c.demo && inWeek(dayOf(c.date)));
  const weekDays = days.filter((d) => inWeek(d.day) && d.cards > 0);
  const cards = weekDays.reduce((sum, d) => sum + d.cards, 0);
  const correct = weekDays.reduce((sum, d) => sum + d.correct, 0);

  return {
    week: { from, to: today },
    classes: weekClasses.length,
    minutesRecorded: Math.round(
      usage
        .filter((u) => inWeek(dayOf(u.createdAt)))
        .reduce((sum, u) => sum + u.seconds, 0) / 60,
    ),
    subjectsThisWeek: [
      ...new Set(weekClasses.map((c) => c.pack.subject.trim()).filter(Boolean)),
    ],
    reviewDays: weekDays.length,
    cardsReviewed: cards,
    accuracy: cards ? Math.round((100 * correct) / cards) : null,
    streak: currentStreak(days, today).current,
    subjects: groupBySubject(classes).map((subject) => {
      const readiness = subjectReadiness(subject.classes, states, today);
      const exam = exams.find(
        (e) => e.subjectKey === subject.key && e.examDate >= today,
      );
      return {
        name: subject.name,
        readiness: readiness.score,
        weakTopics: readiness.weakSpots.map((w) => w.topic),
        exam: exam
          ? { date: exam.examDate, daysLeft: daysBetween(today, exam.examDate) }
          : null,
      };
    }),
  };
}
