import { CLASSES_TABLE } from "../classes";
import { PAPER_MAX_BYTES, type ExamPaper } from "../semester";
import { subjectKey } from "../study/subjects";
import { getSupabase } from "./supabase";

type Row = {
  id: string;
  subject_key: string;
  subject_name: string;
  title: string;
  year: string;
  questions: ExamPaper["questions"];
  created_at: string;
};

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Accounts are not set up.");
  return supabase;
}

/** The subjects of the student's saved classes, to file a paper under. */
export async function listSubjects(): Promise<{ key: string; name: string }[]> {
  const { data, error } = await client()
    .from(CLASSES_TABLE)
    .select("subject, created_at")
    .eq("status", "ready")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error)
    throw new Error(
      "Could not load your subjects. Check your connection and try again.",
    );
  const subjects = new Map<string, string>();
  for (const row of data ?? []) {
    const name = String(row.subject ?? "").trim();
    if (name && !subjects.has(subjectKey(name)))
      subjects.set(subjectKey(name), name);
  }
  return [...subjects].map(([key, name]) => ({ key, name }));
}

export async function listPapers(): Promise<ExamPaper[]> {
  const { data, error } = await client()
    .from("exam_papers")
    .select("id, subject_key, subject_name, title, year, questions, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error)
    throw new Error(
      "Could not load your papers. Check your connection and try again.",
    );
  return (data as Row[]).map((r) => ({
    id: r.id,
    subjectKey: r.subject_key,
    subjectName: r.subject_name,
    title: r.title,
    year: r.year,
    questions: Array.isArray(r.questions) ? r.questions : [],
    createdAt: r.created_at,
  }));
}

export async function deletePaper(id: string): Promise<void> {
  const { error } = await client().from("exam_papers").delete().eq("id", id);
  if (error) throw new Error("Could not delete this paper. Try again.");
}

/**
 * Photos from phones are often several megabytes: they are shrunk in the browser (longest side
 * 2000 px, JPEG) so they stay under the upload limit and upload fast. PDFs are sent as they are.
 */
async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 1.5 * 1024 * 1024)
    return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  return blob
    ? new File([blob], file.name.replace(/\.\w+$/, ".jpg"), {
        type: "image/jpeg",
      })
    : file;
}

/** Sends a past paper to be read. Throws an Error safe to show. */
export async function uploadPaper(
  file: File,
  subject: string,
  title: string,
): Promise<ExamPaper> {
  const { data } = await client().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in again to add a paper.");
  const ready = await shrinkImage(file);
  if (ready.size > PAPER_MAX_BYTES)
    throw new Error("The file is too big. Send a PDF or photo under 4 MB.");
  const form = new FormData();
  form.set("file", ready);
  form.set("subject", subject);
  form.set("title", title);
  let res: Response;
  try {
    res = await fetch("/api/semester/papers", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  } catch {
    throw new Error(
      "Could not reach FocusNotes. Check your connection and try again.",
    );
  }
  const body = (await res.json().catch(() => null)) as {
    paper?: ExamPaper;
    error?: string;
  } | null;
  if (!res.ok || !body?.paper)
    throw new Error(body?.error ?? "Could not read this paper. Try again.");
  return body.paper;
}
