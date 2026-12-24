import type { SavedClass } from "../schema";
import { cardsOfClass, type Card } from "./cards";
import { daysBetween, type Day } from "./dates";
import type { ReviewState } from "./schedule";
import { sameTopic } from "./subjects";

const PRIORITY_WEIGHT = { high: 3, medium: 2, low: 1 } as const;

/**
 * How well the student knows one card today, from 0 to 1: nothing until it has been answered,
 * little after a wrong answer, more as the gap between reviews grows, and less again when a review
 * is long overdue (memory fades).
 */
export function cardStrength(
  state: ReviewState | undefined,
  today: Day,
): number {
  if (!state || state.lastResult === null) return 0;
  if (state.lastResult === "wrong") return 0.2;
  const base = Math.min(1, 0.5 + state.interval / 30);
  const overdue = Math.max(0, daysBetween(state.due, today));
  return Math.round(base * Math.max(0.6, 1 - overdue / 45) * 1000) / 1000;
}

export type TopicReadiness = {
  topic: string;
  priority: keyof typeof PRIORITY_WEIGHT;
  /** In how many past exam papers it came up. */
  papers: number;
  classId: string;
  classTitle: string;
  /** 0 to 1. */
  mastery: number;
  /** The cards that test this topic (its quiz questions, or the class's cards when it has none). */
  cards: Card[];
};

export type SubjectReadiness = {
  /** 0 to 100. */
  score: number;
  topics: TopicReadiness[];
  /** The three topics that would raise the score most, most important first. */
  weakSpots: TopicReadiness[];
};

function average(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

/**
 * Readiness for the exam of one subject: each topic the teacher stressed, weighted by how much it
 * matters for the exam, scored by how well the student knows the questions that test it.
 */
export function subjectReadiness(
  classes: SavedClass[],
  states: ReadonlyMap<string, ReviewState>,
  today: Day,
  /** In how many past exam papers a topic came up: those topics count more. */
  papersFor: (topic: string) => number = () => 0,
): SubjectReadiness {
  const topics: TopicReadiness[] = [];
  for (const saved of classes) {
    const cards = cardsOfClass(saved);
    for (const focus of saved.pack.focus) {
      const linked = cards.filter(
        (c) => c.kind === "quiz" && sameTopic(c.topic, focus.topic),
      );
      const tested = linked.length ? linked : cards;
      topics.push({
        topic: focus.topic,
        priority: focus.priority,
        papers: papersFor(focus.topic),
        classId: saved.id,
        classTitle: saved.pack.title,
        mastery: average(
          tested.map((c) => cardStrength(states.get(c.key), today)),
        ),
        cards: tested,
      });
    }
  }
  // A topic seen in past papers is worth up to three times more.
  const weight = (t: TopicReadiness) => PRIORITY_WEIGHT[t.priority] * (1 + 0.5 * Math.min(t.papers, 4));
  const totalWeight = topics.reduce((sum, t) => sum + weight(t), 0);
  const score = totalWeight
    ? Math.round(
        (100 * topics.reduce((sum, t) => sum + weight(t) * t.mastery, 0)) /
          totalWeight,
      )
    : 0;
  const weakSpots = topics
    .filter((t) => t.mastery < 0.9 && t.cards.length > 0)
    .sort((a, b) => weight(b) * (1 - b.mastery) - weight(a) * (1 - a.mastery))
    .slice(0, 3);
  return { score, topics, weakSpots };
}
