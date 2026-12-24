import type { SavedClass } from "../schema";

/**
 * The AI names each class's subject ("SVT", "Biologie", "biologie "...). Classes are grouped by a
 * normalised key so small differences in case, accents or spaces do not split a subject.
 */
export function subjectKey(name: string): string {
  return (
    name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim() || "other"
  );
}

export type Subject = {
  key: string;
  /** The name as written on the most recent class. */
  name: string;
  /** Newest first. */
  classes: SavedClass[];
};

/** The student's subjects, the one studied most recently first. Demo classes are left out. */
export function groupBySubject(classes: SavedClass[]): Subject[] {
  const map = new Map<string, Subject>();
  const sorted = [...classes]
    .filter((c) => !c.demo)
    .sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
  for (const c of sorted) {
    const key = subjectKey(c.pack.subject);
    const subject = map.get(key) ?? {
      key,
      name: c.pack.subject.trim() || "—",
      classes: [],
    };
    subject.classes.push(c);
    map.set(key, subject);
  }
  return [...map.values()];
}

/** Same topic, written slightly differently by the AI in the focus list and in the quiz. */
export function sameTopic(a: string, b: string): boolean {
  return subjectKey(a) === subjectKey(b);
}
