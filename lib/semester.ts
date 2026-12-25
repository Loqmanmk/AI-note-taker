import { z } from "zod";
import type { SavedClass } from "./schema";
import { subjectKey } from "./study/subjects";

/** Asking a question about the student's own classes. */
export const AskRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Write a longer question.")
    .max(500, "The question is too long."),
  /** Limits the search to one subject. */
  subjectKey: z.string().max(200).optional(),
});
export type AskRequest = z.infer<typeof AskRequestSchema>;

export const AskAnswerSchema = z.object({
  /** False when the classes do not answer the question: the answer then says so. */
  found: z.boolean(),
  answer: z.string().max(4000),
  /** The classes the answer comes from. */
  sources: z
    .array(z.object({ classId: z.string().max(100), why: z.string().max(300) }))
    .max(5),
});
export type AskAnswer = z.infer<typeof AskAnswerSchema>;

/** What the teacher of one subject keeps coming back to, and questions they are likely to ask. */
export const SubjectInsightsSchema = z.object({
  teacher_style: z.array(z.string().max(300)).max(5),
  repeated_themes: z
    .array(z.object({ topic: z.string().max(200), why: z.string().max(400) }))
    .max(6),
  predicted_questions: z
    .array(
      z.object({
        question: z.string().max(600),
        answer: z.string().max(1500),
        topic: z.string().max(200),
        likelihood: z.enum(["high", "medium"]),
      }),
    )
    .max(8),
});
export type SubjectInsights = z.infer<typeof SubjectInsightsSchema>;

/** What the server sends back to a question: the answer and the classes it comes from. */
export const AskResponseSchema = AskAnswerSchema.extend({
  classes: z.array(
    z.object({ id: z.string(), title: z.string(), date: z.string() }),
  ),
});
export type AskResponse = z.infer<typeof AskResponseSchema>;

export const InsightsResultSchema = z.object({
  insights: SubjectInsightsSchema,
  updatedAt: z.string(),
  classes: z.number(),
  papers: z.number(),
  /** New classes or papers came since they were written. */
  stale: z.boolean(),
});
export type InsightsResult = z.infer<typeof InsightsResultSchema>;
export const InsightsResponseSchema = z.object({
  result: InsightsResultSchema.nullable(),
});

export const InsightsRequestSchema = z.object({
  subjectKey: z.string().min(1).max(200),
});

/** The questions read from a past exam paper. */
export const PaperExtractSchema = z.object({
  /** False when the file is not an exam paper (a photo of something else, an empty page). */
  is_exam: z.boolean(),
  year: z.string().max(20),
  questions: z
    .array(z.object({ text: z.string().max(800), topic: z.string().max(200) }))
    .max(60),
});
export type PaperExtract = z.infer<typeof PaperExtractSchema>;

export type ExamPaper = {
  id: string;
  subjectKey: string;
  subjectName: string;
  title: string;
  year: string;
  questions: PaperExtract["questions"];
  createdAt: string;
};

/** Vercel refuses request bodies over 4.5 MB. */
export const ExamPaperSchema = z.object({
  id: z.string(),
  subjectKey: z.string(),
  subjectName: z.string(),
  title: z.string(),
  year: z.string(),
  questions: PaperExtractSchema.shape.questions,
  createdAt: z.string(),
});
export const PaperResponseSchema = z.object({ paper: ExamPaperSchema });

/**
 * The type of a paper file. Phones do not always say it, so the file name's extension is used then.
 * Returns null for anything that is not a PDF or a photo.
 */
export function paperType(
  declared: string,
  fileName: string,
): (typeof PAPER_TYPES)[number] | null {
  if ((PAPER_TYPES as readonly string[]).includes(declared))
    return declared as (typeof PAPER_TYPES)[number];
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  const byExtension: Record<string, (typeof PAPER_TYPES)[number]> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
  };
  return byExtension[extension] ?? null;
}

export const PAPER_MAX_BYTES = 4 * 1024 * 1024;
export const PAPER_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

/** Lower-case words without accents, for matching a question to classes. Short words carry no meaning. */
export function words(text: string): string[] {
  return subjectKey(text)
    .split(" ")
    .filter((w) => w.length > 2);
}

/** The text of a class that the search looks in and that the AI reads. */
export function classText(c: SavedClass): string {
  const p = c.pack;
  return [
    `${p.title} (${p.subject})`,
    p.summary,
    ...p.notes.map((s) => `${s.heading}: ${s.points.join(" ")}`),
    ...p.focus.map((f) => `${f.topic}: ${f.why}`),
    ...p.key_terms.map((t) => `${t.term}: ${t.definition}`),
    ...p.lost_moments.map((l) => `${l.what_was_said}: ${l.simple_explanation}`),
  ].join("\n");
}

/**
 * The classes most likely to answer a question, best first: each word of the question found in a
 * class counts, rarer words more (a word every class has says little), titles and topics double.
 * Free and instant, so only these few classes are sent to the AI.
 */
export function rankClasses(
  classes: SavedClass[],
  question: string,
  limit = 6,
): SavedClass[] {
  const asked = [...new Set(words(question))];
  if (!asked.length) return classes.slice(0, Math.min(limit, 3));
  const docs = classes.map((c) => ({
    c,
    body: new Set(words(classText(c))),
    head: new Set(
      words(
        `${c.pack.title} ${c.pack.subject} ${c.pack.focus.map((f) => f.topic).join(" ")}`,
      ),
    ),
  }));
  const idf = new Map(
    asked.map((w) => [
      w,
      Math.log(
        1 + docs.length / (1 + docs.filter((d) => d.body.has(w)).length),
      ),
    ]),
  );
  return docs
    .map((d) => ({
      c: d.c,
      score: asked.reduce(
        (sum, w) =>
          sum +
          (d.body.has(w) ? idf.get(w)! : 0) +
          (d.head.has(w) ? idf.get(w)! : 0),
        0,
      ),
    }))
    .filter((d) => d.score > 0)
    .sort((a, b) => b.score - a.score || (b.c.date > a.c.date ? 1 : -1))
    .slice(0, limit)
    .map((d) => d.c);
}

/** Whether a paper's question topic and a class's focus topic are about the same thing. */
export function topicsMatch(a: string, b: string): boolean {
  const wa = new Set(words(a));
  const wb = new Set(words(b));
  if (!wa.size || !wb.size) return subjectKey(a) === subjectKey(b);
  const shared = [...wa].filter((w) => wb.has(w)).length;
  return shared / Math.min(wa.size, wb.size) >= 0.6;
}

export type TopicFrequency = {
  topic: string;
  papers: number;
  questions: number;
};

/**
 * How often each topic came up in past papers: in how many papers, and in how many questions.
 * Topics close enough to be the same are counted together. Most frequent first.
 */
export function topicFrequency(
  papers: Pick<ExamPaper, "id" | "questions">[],
): TopicFrequency[] {
  const groups: { topic: string; papers: Set<string>; questions: number }[] =
    [];
  for (const paper of papers) {
    for (const q of paper.questions) {
      if (!q.topic.trim()) continue;
      const group = groups.find((g) => topicsMatch(g.topic, q.topic));
      if (group) {
        group.papers.add(paper.id);
        group.questions++;
      } else
        groups.push({
          topic: q.topic.trim(),
          papers: new Set([paper.id]),
          questions: 1,
        });
    }
  }
  return groups
    .map((g) => ({
      topic: g.topic,
      papers: g.papers.size,
      questions: g.questions,
    }))
    .sort((a, b) => b.papers - a.papers || b.questions - a.questions);
}

/** How many papers a class topic came up in (0 when none), to weigh it more in the readiness score. */
export function paperCount(topic: string, frequency: TopicFrequency[]): number {
  return frequency.find((f) => topicsMatch(f.topic, topic))?.papers ?? 0;
}
