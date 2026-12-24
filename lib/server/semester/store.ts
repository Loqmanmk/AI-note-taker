import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CLASS_COLUMNS,
  CLASSES_TABLE,
  CLASS_LIST_LIMIT,
  rowsToSavedClasses,
} from "../../classes";
import { readPlanStatus } from "../../planStatus";
import type { PlanId } from "../../plans";
import type { SavedClass } from "../../schema";
import {
  SubjectInsightsSchema,
  type ExamPaper,
  type PaperExtract,
  type SubjectInsights,
} from "../../semester";
import type { SupabaseConfig } from "../../supabaseConfig";
import type { AuthUser } from "../auth";
import { userClient } from "../userClient";

export type AiRequestKind = "ask" | "insights" | "paper";
export type CachedInsights = {
  insights: SubjectInsights;
  sourceHash: string;
  updatedAt: string;
};
export type NewPaper = {
  subjectKey: string;
  subjectName: string;
  title: string;
  year: string;
  questions: PaperExtract["questions"];
};

/** The data Ask my semester, subject insights and past papers need, read and written as the student. */
export interface SemesterStore {
  plan(user: AuthUser): Promise<PlanId>;
  classes(user: AuthUser): Promise<SavedClass[]>;
  papers(user: AuthUser, subjectKey: string): Promise<ExamPaper[]>;
  savePaper(user: AuthUser, paper: NewPaper): Promise<ExamPaper>;
  cachedInsights(
    user: AuthUser,
    subjectKey: string,
  ): Promise<CachedInsights | null>;
  saveInsights(
    user: AuthUser,
    subjectKey: string,
    insights: SubjectInsights,
    sourceHash: string,
  ): Promise<string>;
  /** AI requests made since the start of the day (UTC). */
  requestsToday(user: AuthUser): Promise<number>;
  recordRequest(user: AuthUser, kind: AiRequestKind): Promise<void>;
}

type PaperRow = {
  id: string;
  subject_key: string;
  subject_name: string;
  title: string;
  year: string;
  questions: ExamPaper["questions"];
  created_at: string;
};

export function rowToPaper(r: PaperRow): ExamPaper {
  return {
    id: r.id,
    subjectKey: r.subject_key,
    subjectName: r.subject_name,
    title: r.title,
    year: r.year,
    questions: Array.isArray(r.questions) ? r.questions : [],
    createdAt: r.created_at,
  };
}

export const PAPER_COLUMNS =
  "id, subject_key, subject_name, title, year, questions, created_at";

export class SupabaseSemesterStore implements SemesterStore {
  constructor(private readonly config: SupabaseConfig) {}

  private db(user: AuthUser): SupabaseClient {
    return userClient(this.config, user);
  }

  async plan(user: AuthUser): Promise<PlanId> {
    return (await readPlanStatus(this.db(user))).plan;
  }

  async classes(user: AuthUser): Promise<SavedClass[]> {
    const { data, error } = await this.db(user)
      .from(CLASSES_TABLE)
      .select(CLASS_COLUMNS)
      .eq("status", "ready")
      .order("created_at", { ascending: false })
      .limit(CLASS_LIST_LIMIT);
    if (error) throw new Error(`Could not read the classes: ${error.message}`);
    return rowsToSavedClasses(data);
  }

  async papers(user: AuthUser, subjectKey: string): Promise<ExamPaper[]> {
    const { data, error } = await this.db(user)
      .from("exam_papers")
      .select(PAPER_COLUMNS)
      .eq("subject_key", subjectKey)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error(`Could not read the papers: ${error.message}`);
    return (data as PaperRow[]).map(rowToPaper);
  }

  async savePaper(user: AuthUser, paper: NewPaper): Promise<ExamPaper> {
    const { data, error } = await this.db(user)
      .from("exam_papers")
      .insert({
        user_id: user.id,
        subject_key: paper.subjectKey,
        subject_name: paper.subjectName.slice(0, 200),
        title: paper.title.slice(0, 200),
        year: paper.year.slice(0, 20),
        questions: paper.questions,
      })
      .select(PAPER_COLUMNS)
      .single();
    if (error || !data)
      throw new Error(
        `Could not save the paper: ${error?.message ?? "no row"}`,
      );
    return rowToPaper(data as PaperRow);
  }

  async cachedInsights(
    user: AuthUser,
    subjectKey: string,
  ): Promise<CachedInsights | null> {
    const { data, error } = await this.db(user)
      .from("subject_insights")
      .select("insights, source_hash, updated_at")
      .eq("subject_key", subjectKey)
      .maybeSingle();
    if (error) throw new Error(`Could not read the insights: ${error.message}`);
    const parsed = SubjectInsightsSchema.safeParse(data?.insights);
    return data && parsed.success
      ? {
          insights: parsed.data,
          sourceHash: data.source_hash,
          updatedAt: data.updated_at,
        }
      : null;
  }

  async saveInsights(
    user: AuthUser,
    subjectKey: string,
    insights: SubjectInsights,
    sourceHash: string,
  ): Promise<string> {
    const updatedAt = new Date().toISOString();
    const { error } = await this.db(user)
      .from("subject_insights")
      .upsert({
        user_id: user.id,
        subject_key: subjectKey,
        insights,
        source_hash: sourceHash,
        updated_at: updatedAt,
      });
    if (error) throw new Error(`Could not save the insights: ${error.message}`);
    return updatedAt;
  }

  async requestsToday(user: AuthUser): Promise<number> {
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const { count, error } = await this.db(user)
      .from("ai_requests")
      .select("id", { count: "exact", head: true })
      .gte("created_at", dayStart.toISOString());
    if (error) throw new Error(`Could not count AI requests: ${error.message}`);
    return count ?? 0;
  }

  async recordRequest(user: AuthUser, kind: AiRequestKind): Promise<void> {
    const { error } = await this.db(user)
      .from("ai_requests")
      .insert({ user_id: user.id, kind });
    if (error)
      throw new Error(`Could not record the AI request: ${error.message}`);
  }
}
