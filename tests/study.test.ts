import { describe, expect, it } from "vitest";
import { SAMPLE_PACK } from "../lib/sample";
import type { SavedClass, StudyPack } from "../lib/schema";
import {
  addDays,
  applyAnswer,
  buildExamPlan,
  cardStrength,
  cardsOfClass,
  currentStreak,
  daysBetween,
  groupBySubject,
  isDay,
  pickDailySession,
  pickPractice,
  subjectKey,
  subjectReadiness,
  type ReviewState,
} from "../lib/study";

const TODAY = "2026-12-24";
const cls = (
  id: string,
  subject: string,
  date: string,
  pack: Partial<StudyPack> = {},
): SavedClass => ({
  id,
  date,
  demo: false,
  pack: { ...SAMPLE_PACK, subject, ...pack },
});

describe("days", () => {
  it("adds and counts calendar days, across months and years", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(daysBetween("2026-12-24", "2027-01-02")).toBe(9);
    expect(isDay("2026-02-28")).toBe(true);
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("24/12/2026")).toBe(false);
  });
});

describe("subjects", () => {
  it("groups classes whose subject is written differently, newest first, without demos", () => {
    expect(subjectKey("  Biologie ")).toBe(subjectKey("biologie"));
    expect(subjectKey("Mathématiques")).toBe(subjectKey("mathematiques"));
    const subjects = groupBySubject([
      cls("a", "Biologie", "2026-12-01"),
      cls("b", "Maths", "2026-12-10"),
      cls("c", "biologie ", "2026-12-20"),
      { ...cls("d", "Maths", "2026-12-23"), demo: true },
    ]);
    expect(subjects.map((s) => [s.name, s.classes.map((c) => c.id)])).toEqual([
      ["biologie", ["c", "a"]],
      ["Maths", ["b"]],
    ]);
  });
});

describe("spaced repetition", () => {
  const card = { key: "a:q0", classId: "a" };
  it("brings a card back after 1, then 3 days, then longer, and tomorrow after a mistake", () => {
    const s1 = applyAnswer(undefined, card, true, TODAY);
    expect([s1.interval, s1.due]).toEqual([1, "2026-12-25"]);
    const s2 = applyAnswer(s1, card, true, "2026-12-25");
    expect([s2.interval, s2.due]).toEqual([3, "2026-12-28"]);
    const s3 = applyAnswer(s2, card, true, "2026-12-28");
    expect(s3.interval).toBeGreaterThan(3);
    const wrong = applyAnswer(s3, card, false, "2027-01-10");
    expect([wrong.interval, wrong.reps, wrong.lapses, wrong.due]).toEqual([
      1,
      0,
      1,
      "2027-01-11",
    ]);
    expect(wrong.ease).toBeLessThan(s3.ease);
  });
  it("keeps the ease between its limits", () => {
    let s: ReviewState | undefined;
    for (let i = 0; i < 20; i++) s = applyAnswer(s, card, false, TODAY);
    expect(s!.ease).toBe(1.3);
    for (let i = 0; i < 30; i++) s = applyAnswer(s, card, true, TODAY);
    expect(s!.ease).toBe(3);
  });
});

describe("today's review", () => {
  const classes = [
    cls("new", "Bio", "2026-12-23"),
    cls("old", "Bio", "2026-11-01"),
  ];
  const cards = classes.flatMap(cardsOfClass);

  it("gives a full session of new cards on the first day, quiz questions first", () => {
    const session = pickDailySession(cards, new Map(), TODAY);
    expect(session).toHaveLength(Math.min(10, cards.length));
    expect(session[0].kind).toBe("quiz");
    expect(session[0].classId).toBe("new");
  });

  it("puts due cards first, the most overdue first, then a few new ones", () => {
    const states = new Map<string, ReviewState>();
    const due = cards.filter((c) => c.classId === "old").slice(0, 3);
    due.forEach((c, i) =>
      states.set(c.key, {
        ...applyAnswer(undefined, c, true, "2026-12-01"),
        due: addDays(TODAY, -i),
      }),
    );
    const session = pickDailySession(cards, states, TODAY);
    expect(session.slice(0, 3).map((c) => c.key)).toEqual([
      due[2].key,
      due[1].key,
      due[0].key,
    ]);
    expect(session.length).toBeLessThanOrEqual(10);
    expect(
      session.filter((c) => !states.has(c.key)).length,
    ).toBeLessThanOrEqual(5);
  });

  it("does not show again a card already answered today, nor one not due yet", () => {
    const c = cards[0];
    const states = new Map([[c.key, applyAnswer(undefined, c, true, TODAY)]]);
    expect(pickDailySession([c], states, TODAY)).toEqual([]);
  });

  it("practices the weakest cards first", () => {
    const [a, b] = cards;
    const states = new Map([
      [a.key, applyAnswer(undefined, a, true, TODAY)],
      [b.key, applyAnswer(undefined, b, false, TODAY)],
    ]);
    expect(pickPractice([a, b], states)[0].key).toBe(b.key);
  });
});

describe("streak", () => {
  const day = (d: string) => ({ day: d, cards: 5, correct: 4 });
  it("counts days in a row and stays alive until the day ends", () => {
    const days = [day("2026-12-21"), day("2026-12-22"), day("2026-12-23")];
    expect(currentStreak(days, TODAY)).toEqual({
      current: 3,
      doneToday: false,
      best: 3,
    });
    expect(currentStreak([...days, day(TODAY)], TODAY)).toEqual({
      current: 4,
      doneToday: true,
      best: 4,
    });
    expect(currentStreak(days, "2026-12-26").current).toBe(0);
    expect(
      currentStreak([day("2026-12-01"), day("2026-12-02"), day(TODAY)], TODAY),
    ).toEqual({ current: 1, doneToday: true, best: 2 });
  });
});

describe("readiness", () => {
  const saved = cls("c1", "Bio", "2026-12-20");
  const cards = cardsOfClass(saved);

  it("is 0% before any review and rises as the student answers right", () => {
    expect(subjectReadiness([saved], new Map(), TODAY).score).toBe(0);
    const states = new Map(
      cards.map((c) => [c.key, applyAnswer(undefined, c, true, TODAY)]),
    );
    const after = subjectReadiness([saved], states, TODAY);
    expect(after.score).toBeGreaterThan(40);
    expect(after.score).toBeLessThanOrEqual(100);
  });

  it("drops for a wrong answer and fades when a review is long overdue", () => {
    const right = applyAnswer(undefined, cards[0], true, TODAY);
    expect(
      cardStrength(applyAnswer(right, cards[0], false, TODAY), TODAY),
    ).toBe(0.2);
    expect(cardStrength(right, addDays(right.due, 40))).toBeLessThan(
      cardStrength(right, right.due),
    );
  });

  it("names weak spots, the important ones first", () => {
    const { weakSpots, topics } = subjectReadiness([saved], new Map(), TODAY);
    expect(weakSpots.length).toBe(Math.min(3, topics.length));
    expect(weakSpots[0].priority).toBe("high");
  });
});

describe("exam plan", () => {
  const { topics } = subjectReadiness(
    [cls("c1", "Bio", "2026-12-20")],
    new Map(),
    TODAY,
  );

  it("covers every topic before a review day and the exam", () => {
    const plan = buildExamPlan(topics, TODAY, addDays(TODAY, 10));
    expect(plan[0].day).toBe(TODAY);
    expect(plan.at(-1)).toMatchObject({
      kind: "exam",
      day: addDays(TODAY, 10),
    });
    expect(plan.at(-2)).toMatchObject({
      kind: "review",
      day: addDays(TODAY, 9),
    });
    const learned = new Set(
      plan
        .filter((d) => d.kind === "learn")
        .flatMap((d) => d.topics.map((t) => t.topic)),
    );
    expect(learned.size).toBe(new Set(topics.map((t) => t.topic)).size);
    expect(plan.every((d) => d.topics.length <= 3)).toBe(true);
    expect(plan.filter((d) => d.kind === "learn")[0].topics[0].priority).toBe(
      "high",
    );
  });

  it("handles a short time, the exam day itself, and a passed exam", () => {
    const tomorrow = buildExamPlan(topics, TODAY, addDays(TODAY, 1));
    expect(tomorrow.map((d) => d.kind)).toEqual(["learn", "exam"]);
    expect(buildExamPlan(topics, TODAY, TODAY).map((d) => d.kind)).toEqual([
      "exam",
    ]);
    expect(buildExamPlan(topics, TODAY, addDays(TODAY, -1))).toEqual([]);
  });
});
