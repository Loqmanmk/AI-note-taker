import { useMemo, useSyncExternalStore } from "react";
import { paperCount, topicFrequency } from "@shared/semester";
import { papersStore } from "@/lib/papersStore";

/** The past papers of one subject, and in how many of them each topic came up. */
export function useSubjectPapers(subjectKey: string | undefined) {
  const { papers, loaded } = useSyncExternalStore(papersStore.subscribe, papersStore.getSnapshot, papersStore.getSnapshot);
  return useMemo(() => {
    const own = papers.filter((p) => p.subjectKey === subjectKey);
    const frequency = topicFrequency(own);
    return { papers: own, frequency, loaded, papersFor: (topic: string) => paperCount(topic, frequency) };
  }, [papers, loaded, subjectKey]);
}

/** papersFor for every subject at once, for the home screen. */
export function useAllPapers() {
  const { papers } = useSyncExternalStore(papersStore.subscribe, papersStore.getSnapshot, papersStore.getSnapshot);
  return useMemo(() => {
    const bySubject = new Map<string, ReturnType<typeof topicFrequency>>();
    for (const key of new Set(papers.map((p) => p.subjectKey))) {
      bySubject.set(key, topicFrequency(papers.filter((p) => p.subjectKey === key)));
    }
    return (subjectKey: string) => (topic: string) => paperCount(topic, bySubject.get(subjectKey) ?? []);
  }, [papers]);
}
