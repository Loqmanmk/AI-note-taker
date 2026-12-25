import "server-only";
import { CLASS_COLUMNS, CLASSES_TABLE, rowsToSavedClasses } from "../classes";
import {
  PARENT_LINKS_TABLE,
  buildParentReport,
  moroccoDay,
  weekStart,
  type ParentReport,
} from "../parentReport";
import { CLASS_USAGE_TABLE, SUBSCRIPTIONS_TABLE } from "../planStatus";
import { PLANS, effectivePlan } from "../plans";
import { SHARE_TOKEN_PATTERN } from "../sharing";
import { addDays, type ReviewState } from "../study";
import { serviceClient } from "./serviceClient";

export type ParentReportResult =
  | { status: "ok"; report: ParentReport }
  | { status: "not_found" }
  /** The student's plan does not include the report (for example after Premium ended). */
  | { status: "needs_plan" }
  | { status: "unavailable" };

/**
 * The weekly report behind a parent link. The secret key is needed because the parent is not signed
 * in, so every query below is limited to the one student who created this link.
 */
export async function loadParentReport(
  token: string,
): Promise<ParentReportResult> {
  if (!SHARE_TOKEN_PATTERN.test(token)) return { status: "not_found" };
  const db = serviceClient();
  if (!db) return { status: "unavailable" };

  const link = await db
    .from(PARENT_LINKS_TABLE)
    .select("user_id")
    .eq("token", token)
    .maybeSingle();
  if (link.error) return { status: "unavailable" };
  if (!link.data) return { status: "not_found" };
  const userId: string = link.data.user_id;

  const subscription = await db
    .from(SUBSCRIPTIONS_TABLE)
    .select("plan, expires_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (!PLANS[effectivePlan(subscription.data ?? null)].parentReport)
    return { status: "needs_plan" };

  const today = moroccoDay();
  const since = `${addDays(weekStart(today), -1)}T00:00:00Z`;
  const [classes, usage, days, states, exams] = await Promise.all([
    db
      .from(CLASSES_TABLE)
      .select(CLASS_COLUMNS)
      .eq("user_id", userId)
      .eq("status", "ready")
      .order("created_at", { ascending: false })
      .limit(100),
    db
      .from(CLASS_USAGE_TABLE)
      .select("created_at, recording_seconds")
      .eq("user_id", userId)
      .gte("created_at", since)
      .limit(1000),
    db
      .from("study_days")
      .select("day, cards, correct")
      .eq("user_id", userId)
      .order("day", { ascending: false })
      .limit(400),
    db
      .from("review_states")
      .select(
        "card_key, class_id, due, interval_days, ease, reps, lapses, last_result, last_reviewed, updated_at",
      )
      .eq("user_id", userId)
      .limit(20_000),
    db.from("exams").select("subject_key, exam_date").eq("user_id", userId),
  ]);
  if (classes.error) return { status: "unavailable" };

  const stateMap = new Map<string, ReviewState>(
    (states.data ?? []).map((r) => [
      r.card_key,
      {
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
      },
    ]),
  );
  return {
    status: "ok",
    report: buildParentReport({
      classes: rowsToSavedClasses(classes.data),
      usage: (usage.data ?? []).map((u) => ({
        createdAt: u.created_at,
        seconds: u.recording_seconds ?? 0,
      })),
      days: days.data ?? [],
      states: stateMap,
      exams: (exams.data ?? []).map((e) => ({
        subjectKey: e.subject_key,
        examDate: e.exam_date,
      })),
      today,
      dayOf: moroccoDay,
    }),
  };
}
