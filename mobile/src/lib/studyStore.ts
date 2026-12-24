import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { applyAnswer, toDay, type Card, type Day, type ReviewState, type StudyDay } from "@shared/study";

/** An exam date the student set for one subject. */
export type Exam = { subjectKey: string; subjectName: string; examDate: Day; updatedAt: string };

export type StudyData = { states: ReviewState[]; days: StudyDay[]; exams: Exam[] };

export type StudySnapshot = {
  status: "idle" | "loading" | "ready";
  states: ReadonlyMap<string, ReviewState>;
  days: readonly StudyDay[];
  exams: readonly Exam[];
};

const ReviewStateSchema = z.object({
  cardKey: z.string(),
  classId: z.string(),
  due: z.string(),
  interval: z.number(),
  ease: z.number(),
  reps: z.number(),
  lapses: z.number(),
  lastResult: z.enum(["right", "wrong"]).nullable(),
  lastReviewed: z.string().nullable(),
  updatedAt: z.string(),
});
const StudyDataSchema = z.object({
  states: z.array(ReviewStateSchema),
  days: z.array(z.object({ day: z.string(), cards: z.number(), correct: z.number() })),
  exams: z.array(z.object({ subjectKey: z.string(), subjectName: z.string(), examDate: z.string(), updatedAt: z.string() })),
});

const EMPTY: StudyData = { states: [], days: [], exams: [] };

/** The student's account: progress follows them to another phone and to the website. */
class SupabaseStudyBackend {
  constructor(private readonly supabase: SupabaseClient) {}

  async load(): Promise<StudyData> {
    const [states, days, exams] = await Promise.all([
      this.supabase.from("review_states").select("*").limit(20_000),
      this.supabase.from("study_days").select("day, cards, correct").order("day", { ascending: false }).limit(1000),
      this.supabase.from("exams").select("subject_key, subject_name, exam_date, updated_at"),
    ]);
    const error = states.error ?? days.error ?? exams.error;
    if (error) throw new Error(error.message);
    return {
      states: (states.data ?? []).map((r) => ({
        cardKey: r.card_key,
        classId: r.class_id,
        due: r.due,
        interval: r.interval_days,
        ease: r.ease,
        reps: r.reps,
        lapses: r.lapses,
        lastResult: r.last_result,
        lastReviewed: r.last_reviewed,
        updatedAt: r.updated_at,
      })),
      days: days.data ?? [],
      exams: (exams.data ?? []).map((r) => ({
        subjectKey: r.subject_key,
        subjectName: r.subject_name,
        examDate: r.exam_date,
        updatedAt: r.updated_at,
      })),
    };
  }

  async saveStates(states: ReviewState[]) {
    if (!states.length) return;
    const { error } = await this.supabase.from("review_states").upsert(
      states.map((s) => ({
        card_key: s.cardKey,
        class_id: s.classId,
        due: s.due,
        interval_days: s.interval,
        ease: s.ease,
        reps: s.reps,
        lapses: s.lapses,
        last_result: s.lastResult,
        last_reviewed: s.lastReviewed,
        updated_at: s.updatedAt,
      })),
    );
    if (error) throw new Error(error.message);
  }

  async saveDays(days: StudyDay[]) {
    if (!days.length) return;
    const { error } = await this.supabase.from("study_days").upsert(days);
    if (error) throw new Error(error.message);
  }

  async saveExam(exam: Exam) {
    const { error } = await this.supabase.from("exams").upsert({
      subject_key: exam.subjectKey,
      subject_name: exam.subjectName,
      exam_date: exam.examDate,
      updated_at: exam.updatedAt,
    });
    if (error) throw new Error(error.message);
  }

  async deleteExam(subjectKey: string) {
    const { error } = await this.supabase.from("exams").delete().eq("subject_key", subjectKey);
    if (error) throw new Error(error.message);
  }
}

/** The newest copy of each item wins; a study day keeps the most cards seen on any device. */
function merge(local: StudyData, remote: StudyData): StudyData {
  const states = new Map(remote.states.map((s) => [s.cardKey, s]));
  for (const s of local.states) {
    const r = states.get(s.cardKey);
    if (!r || s.updatedAt > r.updatedAt) states.set(s.cardKey, s);
  }
  const days = new Map(remote.days.map((d) => [d.day, d]));
  for (const d of local.days) {
    const r = days.get(d.day);
    if (!r || d.cards > r.cards) days.set(d.day, d);
  }
  const exams = new Map(remote.exams.map((e) => [e.subjectKey, e]));
  for (const e of local.exams) {
    const r = exams.get(e.subjectKey);
    if (!r || e.updatedAt > r.updatedAt) exams.set(e.subjectKey, e);
  }
  return { states: [...states.values()], days: [...days.values()], exams: [...exams.values()] };
}

type Listener = () => void;

/**
 * Review progress, study days and exam dates. Everything is saved on the phone first, so a
 * review done without a connection is never lost, then sent to the account; the next load
 * merges both copies and sends what the account is missing.
 */
class StudyStore {
  private snapshot: StudySnapshot = { status: "idle", states: new Map(), days: [], exams: [] };
  private data: StudyData = EMPTY;
  private cacheKey = "";
  private remote: SupabaseStudyBackend | null = null;
  private generation = 0;
  private readonly listeners = new Set<Listener>();

  subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): StudySnapshot => this.snapshot;

  /** Loads the progress of the signed-in student (or of this phone when accounts are off). */
  async setUser(userId: string | null, supabase: SupabaseClient | null) {
    const generation = ++this.generation;
    this.remote = userId && supabase ? new SupabaseStudyBackend(supabase) : null;
    this.cacheKey = `focusnotes.study.v1:${userId ?? "local"}`;
    this.publish(EMPTY, "loading");

    const cached = await this.readCache();
    if (generation !== this.generation) return;
    this.publish(cached, "ready");
    if (!this.remote) return;

    try {
      const remote = await this.remote.load();
      if (generation !== this.generation) return;
      const merged = merge(cached, remote);
      this.publish(merged, "ready");
      this.writeCache();
      // Send what the account is missing (reviews done offline, or before the tables existed).
      const remoteStates = new Map(remote.states.map((s) => [s.cardKey, s.updatedAt]));
      const remoteDays = new Map(remote.days.map((d) => [d.day, d.cards]));
      await Promise.all([
        this.remote.saveStates(merged.states.filter((s) => (remoteStates.get(s.cardKey) ?? "") < s.updatedAt)),
        this.remote.saveDays(merged.days.filter((d) => (remoteDays.get(d.day) ?? -1) < d.cards)),
      ]);
    } catch (err) {
      // Offline, or the study tables are not set up yet: the phone's copy is used and sent later.
      console.info("[study] using this phone's copy for now:", err instanceof Error ? err.message : err);
    }
  }

  /** Records one answer at once, so leaving in the middle of a session keeps what was done. */
  answer(card: Card, correct: boolean) {
    const previous = this.snapshot.states.get(card.key);
    const next = applyAnswer(previous, card, correct, toDay());
    this.update({ ...this.data, states: [...this.data.states.filter((s) => s.cardKey !== card.key), next] });
    this.remote?.saveStates([next]).catch(() => {});
  }

  /** Counts a finished session towards today's streak. */
  finishSession(cards: number, correct: number) {
    if (cards <= 0) return;
    const today = toDay();
    const existing = this.data.days.find((d) => d.day === today);
    const day: StudyDay = { day: today, cards: (existing?.cards ?? 0) + cards, correct: (existing?.correct ?? 0) + correct };
    this.update({ ...this.data, days: [...this.data.days.filter((d) => d.day !== today), day] });
    this.remote?.saveDays([day]).catch(() => {});
  }

  async setExam(subjectKey: string, subjectName: string, examDate: Day) {
    const exam: Exam = { subjectKey, subjectName, examDate, updatedAt: new Date().toISOString() };
    this.update({ ...this.data, exams: [...this.data.exams.filter((e) => e.subjectKey !== subjectKey), exam] });
    await this.remote?.saveExam(exam).catch(() => {});
  }

  /** Throws when the account cannot be reached, so the exam does not come back on the next load. */
  async removeExam(subjectKey: string) {
    await this.remote?.deleteExam(subjectKey);
    this.update({ ...this.data, exams: this.data.exams.filter((e) => e.subjectKey !== subjectKey) });
  }

  /** Forgets the student's progress on this phone, for example after deleting the account. */
  async forget(userId: string) {
    await AsyncStorage.removeItem(`focusnotes.study.v1:${userId}`).catch(() => {});
  }

  private update(data: StudyData) {
    this.publish(data, "ready");
    this.writeCache();
  }

  private publish(data: StudyData, status: StudySnapshot["status"]) {
    this.data = data;
    this.snapshot = {
      status,
      states: new Map(data.states.map((s) => [s.cardKey, s])),
      days: data.days,
      exams: data.exams,
    };
    this.listeners.forEach((listener) => listener());
  }

  private async readCache(): Promise<StudyData> {
    try {
      const parsed = StudyDataSchema.safeParse(JSON.parse((await AsyncStorage.getItem(this.cacheKey)) ?? "null"));
      return parsed.success ? parsed.data : EMPTY;
    } catch {
      return EMPTY;
    }
  }

  private writeCache() {
    const key = this.cacheKey;
    if (key) AsyncStorage.setItem(key, JSON.stringify(this.data)).catch(() => {});
  }
}

export const studyStore = new StudyStore();
