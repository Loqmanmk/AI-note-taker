import {
  AskResponseSchema,
  InsightsResponseSchema,
  type AskResponse,
  type InsightsResult,
} from "@shared/semester";
import { postAndParse } from "./api";

const json = (body: unknown): RequestInit => ({
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

/** Asks a question about the student's own classes (optionally one subject's). Throws an Error safe to show. */
export function askSemester(question: string, subjectKey?: string): Promise<AskResponse> {
  return postAndParse("/api/semester/ask", json({ question, ...(subjectKey ? { subjectKey } : {}) }), AskResponseSchema);
}

/** The saved teacher insights of a subject, or null when none were written yet. No AI cost. */
export async function savedInsights(subjectKey: string): Promise<InsightsResult | null> {
  const path = `/api/semester/insights?subject=${encodeURIComponent(subjectKey)}`;
  return (await postAndParse(path, { method: "GET" }, InsightsResponseSchema)).result;
}

/** Writes the teacher insights of a subject (or reuses them when nothing changed). */
export async function writeInsights(subjectKey: string): Promise<InsightsResult | null> {
  return (await postAndParse("/api/semester/insights", json({ subjectKey }), InsightsResponseSchema)).result;
}
