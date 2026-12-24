import type { SavedClass, StudyPack } from "../schema";
import { subjectKey } from "./subjects";

type QuizItem = StudyPack["quiz"][number];

/** One thing to remember, taken from a class the AI already wrote: a quiz question or a key term. */
export type Card =
  | {
      key: string;
      classId: string;
      subjectKey: string;
      kind: "quiz";
      topic: string;
      quiz: QuizItem;
    }
  | {
      key: string;
      classId: string;
      subjectKey: string;
      kind: "term";
      topic: null;
      term: string;
      definition: string;
    };

/**
 * Every card of a class, with a key that stays the same as long as the class exists, so the
 * student's progress on each card can be stored.
 */
export function cardsOfClass(saved: SavedClass): Card[] {
  if (saved.demo) return [];
  const subject = subjectKey(saved.pack.subject);
  const quiz: Card[] = saved.pack.quiz.map((q, i) => ({
    key: `${saved.id}:q${i}`,
    classId: saved.id,
    subjectKey: subject,
    kind: "quiz",
    topic: q.topic,
    quiz: q,
  }));
  const terms: Card[] = saved.pack.key_terms.map((t, i) => ({
    key: `${saved.id}:t${i}`,
    classId: saved.id,
    subjectKey: subject,
    kind: "term",
    topic: null,
    term: t.term,
    definition: t.definition,
  }));
  return [...quiz, ...terms];
}

export function allCards(classes: SavedClass[]): Card[] {
  return classes.flatMap(cardsOfClass);
}
