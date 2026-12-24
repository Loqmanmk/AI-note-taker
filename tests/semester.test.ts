import { describe, expect, it, vi } from "vitest";
import { SAMPLE_PACK } from "../lib/sample";
import type { SavedClass, StudyPack } from "../lib/schema";
import {
  rankClasses,
  topicFrequency,
  topicsMatch,
  paperCount,
  type ExamPaper,
  type SubjectInsights,
} from "../lib/semester";
import { buildExamPlan, subjectReadiness } from "../lib/study";
import type { JsonModel, JsonRequest } from "../lib/server/jsonModel";
import {
  AiLimitError,
  NotAnExamError,
  SemesterService,
  insightsSourceHash,
} from "../lib/server/semester/service";
import type {
  CachedInsights,
  NewPaper,
  SemesterStore,
} from "../lib/server/semester/store";

const cls = (
  id: string,
  subject: string,
  pack: Partial<StudyPack> = {},
  date = "2026-12-01T10:00:00Z",
): SavedClass => ({
  id,
  date,
  demo: false,
  pack: { ...SAMPLE_PACK, subject, ...pack },
});

const photosynthesis = cls("bio1", "SVT", {
  title: "La photosynthèse",
  summary:
    "Les plantes fabriquent du glucose à partir de lumière, d'eau et de CO₂ dans les chloroplastes.",
  focus: [
    {
      topic: "Les deux phases de la photosynthèse",
      priority: "high",
      why: "Question classique.",
      evidence: "",
    },
  ],
});
const respiration = cls("bio2", "SVT", {
  title: "La respiration cellulaire",
  summary: "La mitochondrie produit de l'ATP en dégradant le glucose.",
  focus: [
    {
      topic: "Le rôle de la mitochondrie",
      priority: "medium",
      why: "Souvent demandé.",
      evidence: "",
    },
  ],
});
const derivatives = cls("math1", "Maths", {
  title: "Les dérivées",
  summary:
    "La dérivée d'un produit se calcule avec la formule (uv)' = u'v + uv'.",
  focus: [
    {
      topic: "Dérivée d'un produit",
      priority: "high",
      why: "Exercice type.",
      evidence: "",
    },
  ],
});

describe("finding the classes that answer a question", () => {
  it("ranks the class that talks about the question first", () => {
    const ranked = rankClasses(
      [derivatives, respiration, photosynthesis],
      "Où se passe la photosynthèse ?",
    );
    expect(ranked[0].id).toBe("bio1");
  });

  it("ignores accents and case, and leaves out classes that share no word", () => {
    const ranked = rankClasses(
      [derivatives, respiration, photosynthesis],
      "role de la MITOCHONDRIE",
    );
    expect(ranked.map((c) => c.id)).toEqual(["bio2"]);
  });

  it("returns nothing when no class is related", () => {
    expect(
      rankClasses([derivatives], "Quelle est la capitale du Japon ?"),
    ).toEqual([]);
  });
});

describe("past paper topics", () => {
  it("matches topics written slightly differently", () => {
    expect(
      topicsMatch(
        "Les deux phases de la photosynthèse",
        "phases de la photosynthese",
      ),
    ).toBe(true);
    expect(
      topicsMatch("Dérivée d'un produit", "La respiration cellulaire"),
    ).toBe(false);
  });

  it("counts in how many papers each topic came up, most frequent first", () => {
    const papers = [
      {
        id: "p1",
        questions: [
          { text: "q", topic: "Phases de la photosynthèse" },
          { text: "q", topic: "Mitochondrie" },
        ],
      },
      {
        id: "p2",
        questions: [
          { text: "q", topic: "Les phases de la photosynthèse" },
          { text: "q", topic: "Phases de la photosynthese" },
        ],
      },
    ];
    const frequency = topicFrequency(papers);
    expect(frequency[0]).toEqual({
      topic: "Phases de la photosynthèse",
      papers: 2,
      questions: 3,
    });
    expect(frequency[1]).toMatchObject({ topic: "Mitochondrie", papers: 1 });
    expect(paperCount("Les deux phases de la photosynthèse", frequency)).toBe(
      2,
    );
  });

  it("make topics seen in papers count more in the readiness score and come first in the plan", () => {
    const classes = [photosynthesis, respiration];
    const known = new Map([
      [
        "bio2:q0",
        {
          cardKey: "bio2:q0",
          classId: "bio2",
          due: "2027-01-10",
          interval: 30,
          ease: 2.5,
          reps: 4,
          lapses: 0,
          lastResult: "right" as const,
          lastReviewed: "2026-12-20",
          updatedAt: "",
        },
      ],
    ]);
    const without = subjectReadiness(classes, known, "2026-12-24");
    const withPapers = subjectReadiness(classes, known, "2026-12-24", (t) =>
      t.includes("mitochondrie") ? 3 : 0,
    );
    // The topic the student knows came up in papers: it weighs more, so the score rises.
    expect(withPapers.score).toBeGreaterThan(without.score);
    const plan = buildExamPlan(
      subjectReadiness(classes, new Map(), "2026-12-24", (t) =>
        t.includes("mitochondrie") ? 2 : 0,
      ).topics.map((t) => ({ ...t, priority: "high" as const })),
      "2026-12-24",
      "2026-12-27",
    );
    expect(plan[0].topics[0].topic).toBe("Le rôle de la mitochondrie");
  });
});

/** A store kept in memory, standing in for Supabase. */
class FakeStore implements SemesterStore {
  requests: string[] = [];
  saved: NewPaper[] = [];
  insights = new Map<string, CachedInsights>();
  constructor(
    public classList: SavedClass[],
    public paperList: ExamPaper[] = [],
    public planId: "free" | "premium" | "pro" = "free",
    public usedToday = 0,
  ) {}
  async plan() {
    return this.planId;
  }
  async classes() {
    return this.classList;
  }
  async papers(_u: unknown, key: string) {
    return this.paperList.filter((p) => p.subjectKey === key);
  }
  async savePaper(_u: unknown, paper: NewPaper): Promise<ExamPaper> {
    this.saved.push(paper);
    return { id: "new", ...paper, createdAt: "2026-12-24T00:00:00Z" };
  }
  async cachedInsights(_u: unknown, key: string) {
    return this.insights.get(key) ?? null;
  }
  async saveInsights(
    _u: unknown,
    key: string,
    insights: SubjectInsights,
    sourceHash: string,
  ) {
    this.insights.set(key, {
      insights,
      sourceHash,
      updatedAt: "2026-12-24T00:00:00Z",
    });
    return "2026-12-24T00:00:00Z";
  }
  async requestsToday() {
    return this.usedToday + this.requests.length;
  }
  async recordRequest(_u: unknown, kind: string) {
    this.requests.push(kind);
  }
}

const user = { id: "u1", accessToken: "t" };
const fakeModel = (answer: unknown) => {
  const generate = vi.fn<(request: JsonRequest<unknown>) => Promise<unknown>>(
    async () => answer,
  );
  return { model: { generate } as unknown as JsonModel, generate };
};
const INSIGHTS: SubjectInsights = {
  teacher_style: ["Repeats definitions"],
  repeated_themes: [{ topic: "Photosynthèse", why: "Every class" }],
  predicted_questions: [
    {
      question: "Q?",
      answer: "A.",
      topic: "Photosynthèse",
      likelihood: "high",
    },
  ],
};

describe("Ask my semester", () => {
  it("answers from the matching classes only, and keeps only sources that exist", async () => {
    const store = new FakeStore([photosynthesis, respiration, derivatives]);
    const { model, generate } = fakeModel({
      found: true,
      answer: "Dans les chloroplastes.",
      sources: [
        { classId: "bio1", why: "Le cours" },
        { classId: "invented", why: "?" },
      ],
    });
    const answer = await new SemesterService(store, model).ask(user, {
      question: "Où se passe la photosynthèse ?",
    });
    expect(answer.sources.map((s) => s.classId)).toEqual(["bio1"]);
    expect(answer.classes).toEqual([
      { id: "bio1", title: "La photosynthèse", date: photosynthesis.date },
    ]);
    const sent = (generate.mock.calls[0][0].input[0] as { text: string }).text;
    expect(sent).toContain("[class:bio1]");
    expect(sent).not.toContain("[class:math1]");
    expect(store.requests).toEqual(["ask"]);
  });

  it("does not call the AI, nor count a request, when no class is related", async () => {
    const store = new FakeStore([derivatives]);
    const { model, generate } = fakeModel({});
    const answer = await new SemesterService(store, model).ask(user, {
      question: "Quelle est la capitale du Japon ?",
    });
    expect(answer.found).toBe(false);
    expect(generate).not.toHaveBeenCalled();
    expect(store.requests).toEqual([]);
  });

  it("refuses once the plan's daily requests are used, without calling the AI", async () => {
    const store = new FakeStore([photosynthesis], [], "free", 5);
    const { model, generate } = fakeModel({});
    await expect(
      new SemesterService(store, model).ask(user, {
        question: "photosynthèse ?",
      }),
    ).rejects.toBeInstanceOf(AiLimitError);
    expect(generate).not.toHaveBeenCalled();
  });

  it("searches only one subject when asked", async () => {
    const store = new FakeStore([photosynthesis, derivatives]);
    const { model, generate } = fakeModel({
      found: false,
      answer: "",
      sources: [],
    });
    await new SemesterService(store, model).ask(user, {
      question: "dérivée d'un produit",
      subjectKey: "svt",
    });
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("teacher insights", () => {
  it("writes them once, then reuses them until the subject has new classes or papers", async () => {
    const store = new FakeStore([photosynthesis, respiration]);
    const { model, generate } = fakeModel(INSIGHTS);
    const service = new SemesterService(store, model);
    expect((await service.insights(user, "svt"))?.insights).toEqual(INSIGHTS);
    await service.insights(user, "svt");
    expect(generate).toHaveBeenCalledTimes(1);
    expect(await service.cachedInsights(user, "svt")).toMatchObject({
      stale: false,
      classes: 2,
    });

    store.classList = [
      ...store.classList,
      cls("bio3", "svt ", { title: "Le chloroplaste" }),
    ];
    expect(await service.cachedInsights(user, "svt")).toMatchObject({
      stale: true,
    });
    await service.insights(user, "svt");
    expect(generate).toHaveBeenCalledTimes(2);
    expect(store.requests).toEqual(["insights", "insights"]);
  });

  it("include past papers in what the AI reads", async () => {
    const paper: ExamPaper = {
      id: "p1",
      subjectKey: "svt",
      subjectName: "SVT",
      title: "Bac 2024",
      year: "2024",
      createdAt: "2026-01-01T00:00:00Z",
      questions: [
        {
          text: "Décrire la phase claire",
          topic: "Phases de la photosynthèse",
        },
      ],
    };
    const store = new FakeStore([photosynthesis], [paper]);
    const { model, generate } = fakeModel(INSIGHTS);
    await new SemesterService(store, model).insights(user, "svt");
    expect(
      (generate.mock.calls[0][0].input[0] as { text: string }).text,
    ).toContain("Décrire la phase claire");
    expect(insightsSourceHash([photosynthesis], [paper])).not.toBe(
      insightsSourceHash([photosynthesis], []),
    );
  });

  it("return nothing for a subject without classes", async () => {
    const { model } = fakeModel(INSIGHTS);
    expect(
      await new SemesterService(new FakeStore([derivatives]), model).insights(
        user,
        "svt",
      ),
    ).toBeNull();
  });
});

describe("past exam papers", () => {
  const file = { base64: "JVBERi0=", mimeType: "application/pdf" };

  it("saves the questions under the subject, giving the AI the class topics to reuse", async () => {
    const store = new FakeStore([photosynthesis]);
    const { model, generate } = fakeModel({
      is_exam: true,
      year: "2024",
      questions: [{ text: "Q1", topic: "Les deux phases de la photosynthèse" }],
    });
    const paper = await new SemesterService(store, model).readPaper(
      user,
      file,
      " SVT",
      "Bac 2024",
    );
    expect(paper).toMatchObject({
      subjectKey: "svt",
      year: "2024",
      title: "Bac 2024",
    });
    expect(generate.mock.calls[0][0].system).toContain(
      "Les deux phases de la photosynthèse",
    );
    expect(store.requests).toEqual(["paper"]);
  });

  it("refuses a file that is not an exam, and saves nothing", async () => {
    const store = new FakeStore([photosynthesis]);
    const { model } = fakeModel({ is_exam: false, year: "", questions: [] });
    await expect(
      new SemesterService(store, model).readPaper(user, file, "SVT", "photo"),
    ).rejects.toBeInstanceOf(NotAnExamError);
    expect(store.saved).toEqual([]);
  });
});
