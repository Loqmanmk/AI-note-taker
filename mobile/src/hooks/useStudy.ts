import { useMemo, useSyncExternalStore } from "react";
import { currentStreak, groupBySubject, toDay } from "@shared/study";
import { studyStore } from "@/lib/studyStore";
import { useClassHistory } from "./useClassHistory";

/** The student's review progress, subjects and streak, kept up to date. */
export function useStudy() {
  const snapshot = useSyncExternalStore(studyStore.subscribe, studyStore.getSnapshot, studyStore.getSnapshot);
  const { items } = useClassHistory();
  const today = toDay();
  const subjects = useMemo(() => groupBySubject(items), [items]);
  const streak = useMemo(() => currentStreak(snapshot.days, today), [snapshot.days, today]);
  return { ...snapshot, classes: items, subjects, streak, today };
}
