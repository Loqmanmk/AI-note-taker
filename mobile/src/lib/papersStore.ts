import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExamPaper } from "@shared/semester";

type Snapshot = { papers: readonly ExamPaper[]; loaded: boolean };
type Row = {
  id: string;
  subject_key: string;
  subject_name: string;
  title: string;
  year: string;
  questions: ExamPaper["questions"];
  created_at: string;
};

/**
 * The past exam papers the student added (on the website). Read from their account; without an
 * account, or before the tables exist, there are simply none.
 */
class PapersStore {
  private snapshot: Snapshot = { papers: [], loaded: false };
  private supabase: SupabaseClient | null = null;
  private generation = 0;
  private readonly listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): Snapshot => this.snapshot;

  setUser(supabase: SupabaseClient | null) {
    this.supabase = supabase;
    this.publish({ papers: [], loaded: false });
    void this.refresh();
  }

  async refresh() {
    const generation = ++this.generation;
    if (!this.supabase) return this.publish({ papers: [], loaded: true });
    const { data, error } = await this.supabase
      .from("exam_papers")
      .select("id, subject_key, subject_name, title, year, questions, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
    if (generation !== this.generation) return;
    if (error) {
      console.info("[papers] not available yet:", error.message);
      return this.publish({ ...this.snapshot, loaded: true });
    }
    this.publish({
      loaded: true,
      papers: (data as Row[]).map((r) => ({
        id: r.id,
        subjectKey: r.subject_key,
        subjectName: r.subject_name,
        title: r.title,
        year: r.year,
        questions: Array.isArray(r.questions) ? r.questions : [],
        createdAt: r.created_at,
      })),
    });
  }

  private publish(snapshot: Snapshot) {
    this.snapshot = snapshot;
    this.listeners.forEach((l) => l());
  }
}

export const papersStore = new PapersStore();
