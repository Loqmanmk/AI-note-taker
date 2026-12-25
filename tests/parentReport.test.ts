import { describe, expect, it } from "vitest";
import { buildParentReport, moroccoDay, weekStart } from "../lib/parentReport";
import { PLANS } from "../lib/plans";
import { SAMPLE_PACK } from "../lib/sample";
import type { SavedClass } from "../lib/schema";

const cls = (id: string, subject: string, date: string): SavedClass => ({
  id,
  date,
  demo: false,
  pack: { ...SAMPLE_PACK, subject },
});
const dayOf = (iso: string) => iso.slice(0, 10);

describe("parent report", () => {
  it("counts this week only, from Monday to today", () => {
    expect(weekStart("2026-12-24")).toBe("2026-12-21"); // a Thursday
    expect(weekStart("2026-12-21")).toBe("2026-12-21");
    expect(weekStart("2026-12-27")).toBe("2026-12-21"); // Sunday belongs to the week that started Monday

    const report = buildParentReport({
      classes: [
        cls("a", "SVT", "2026-12-22T09:00:00Z"),
        cls("b", "Maths", "2026-12-23T09:00:00Z"),
        cls("old", "Physique", "2026-12-18T09:00:00Z"),
      ],
      usage: [
        { createdAt: "2026-12-22T09:00:00Z", seconds: 3600 },
        { createdAt: "2026-12-23T09:00:00Z", seconds: 1800 },
        { createdAt: "2026-12-18T09:00:00Z", seconds: 3600 },
      ],
      days: [
        { day: "2026-12-22", cards: 10, correct: 8 },
        { day: "2026-12-23", cards: 10, correct: 6 },
        { day: "2026-12-24", cards: 0, correct: 0 },
        { day: "2026-12-19", cards: 10, correct: 10 },
      ],
      states: new Map(),
      exams: [
        { subjectKey: "svt", examDate: "2027-01-10" },
        { subjectKey: "maths", examDate: "2026-12-01" },
      ],
      today: "2026-12-24",
      dayOf,
    });
    expect(report.week).toEqual({ from: "2026-12-21", to: "2026-12-24" });
    expect(report.classes).toBe(2);
    expect(report.minutesRecorded).toBe(90);
    expect(report.subjectsThisWeek).toEqual(["SVT", "Maths"]);
    expect(report.reviewDays).toBe(2);
    expect(report.cardsReviewed).toBe(20);
    expect(report.accuracy).toBe(70);
    // Every subject the student has, with the exams still to come.
    expect(report.subjects.map((s) => s.name)).toEqual([
      "Maths",
      "SVT",
      "Physique",
    ]);
    expect(report.subjects.find((s) => s.name === "SVT")?.exam).toEqual({
      date: "2027-01-10",
      daysLeft: 17,
    });
    expect(report.subjects.find((s) => s.name === "Maths")?.exam).toBeNull();
  });

  it("has no accuracy without reviews, and never includes the notes themselves", () => {
    const report = buildParentReport({
      classes: [],
      usage: [],
      days: [],
      states: new Map(),
      exams: [],
      today: "2026-12-24",
      dayOf,
    });
    expect(report.accuracy).toBeNull();
    expect(
      JSON.stringify(
        buildParentReport({
          classes: [cls("a", "SVT", "2026-12-22T09:00:00Z")],
          usage: [],
          days: [],
          states: new Map(),
          exams: [],
          today: "2026-12-24",
          dayOf,
        }),
      ),
    ).not.toContain(SAMPLE_PACK.summary.slice(0, 30));
  });

  it("uses Morocco's calendar day, whatever the server's time zone", () => {
    // From the time zone database, not a fixed offset: Morocco's offset changes during the year.
    expect(moroccoDay("2026-07-01T23:30:00Z")).toBe("2026-07-02");
    expect(moroccoDay("2026-07-01T22:30:00Z")).toBe("2026-07-01");
  });

  it("is part of Premium and Pro only", () => {
    expect([
      PLANS.free.parentReport,
      PLANS.premium.parentReport,
      PLANS.pro.parentReport,
    ]).toEqual([false, true, true]);
  });
});
