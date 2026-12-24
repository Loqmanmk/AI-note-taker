"use client";

import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { AppHeader } from "@/components/AppHeader";
import { useAuth } from "@/hooks/useAuth";
import {
  deletePaper,
  listPapers,
  listSubjects,
  uploadPaper,
} from "@/lib/client/papers";
import { PAPER_TYPES, topicFrequency, type ExamPaper } from "@/lib/semester";

const NEW_SUBJECT = "__new__";

/**
 * Past exam papers: the student adds old exams (PDF or photo); FocusNotes reads their questions,
 * finds the topics that keep coming back, and the app counts those topics more. Files are not kept.
 */
export default function PapersPage() {
  const auth = useAuth();
  const [subjects, setSubjects] = useState<{ key: string; name: string }[]>([]);
  const [papers, setPapers] = useState<ExamPaper[]>([]);
  const [subject, setSubject] = useState("");
  const [newSubject, setNewSubject] = useState("");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!auth.session) return;
    let active = true;
    Promise.all([listSubjects(), listPapers()])
      .then(([s, p]) => {
        if (!active) return;
        setSubjects(s);
        setPapers(p);
        setSubject((current) => current || s[0]?.key || NEW_SUBJECT);
      })
      .catch(
        (err) =>
          active &&
          setError(
            err instanceof Error ? err.message : "Could not load your papers.",
          ),
      );
    return () => {
      active = false;
    };
  }, [auth.session]);

  const bySubject = useMemo(() => {
    const groups = new Map<string, ExamPaper[]>();
    for (const p of papers)
      groups.set(p.subjectKey, [...(groups.get(p.subjectKey) ?? []), p]);
    return [...groups.values()];
  }, [papers]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const subjectName =
      subject === NEW_SUBJECT
        ? newSubject.trim()
        : subjects.find((s) => s.key === subject)?.name;
    if (!file || !subjectName) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const paper = await uploadPaper(file, subjectName, title.trim());
      setPapers((p) => [paper, ...p]);
      setNotice(
        `Read ${paper.questions.length} questions from “${paper.title}”.`,
      );
      setFile(null);
      setTitle("");
      const input = document.getElementById(
        "paper-file",
      ) as HTMLInputElement | null;
      if (input) input.value = "";
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not read this paper.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove(paper: ExamPaper) {
    if (!window.confirm(`Delete “${paper.title}”?`)) return;
    try {
      await deletePaper(paper.id);
      setPapers((p) => p.filter((x) => x.id !== paper.id));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not delete this paper.",
      );
    }
  }

  return (
    <main className="shell legal">
      <AppHeader />
      <h1>Past exam papers</h1>
      <p>
        Add old exams of your subjects. FocusNotes reads their questions, finds
        the topics that keep coming back, and counts them more in your readiness
        score, your revision plan and your likely exam questions in the app.
      </p>
      <p className="muted">
        Only the questions are kept, in your account. The file itself is deleted
        right after reading. PDF or photo, up to 4 MB.
      </p>

      {!auth.enabled ? (
        <p className="warn">Accounts are not set up on this server.</p>
      ) : auth.loading ? null : !auth.session ? (
        <>
          <p>Sign in with the Google account you use in the app.</p>
          <button
            type="button"
            className="btn primary google"
            onClick={auth.signIn}
          >
            <span aria-hidden="true" className="g">
              G
            </span>
            Continue with Google
          </button>
        </>
      ) : (
        <>
          <form className="card paperform" onSubmit={submit}>
            <label>
              Subject
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                {subjects.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.name}
                  </option>
                ))}
                <option value={NEW_SUBJECT}>Another subject…</option>
              </select>
            </label>
            {subject === NEW_SUBJECT && (
              <label>
                Subject name, as in your classes
                <input
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  maxLength={200}
                  required
                />
              </label>
            )}
            <label>
              Name (optional)
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Bac 2024, normal session"
                maxLength={200}
              />
            </label>
            <label>
              File
              <input
                id="paper-file"
                type="file"
                accept={PAPER_TYPES.join(",")}
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                required
              />
            </label>
            <button
              type="submit"
              className="btn primary"
              disabled={busy || !file}
              aria-busy={busy}
            >
              {busy ? "Reading the paper… (up to a minute)" : "Add this paper"}
            </button>
          </form>

          {notice && <p role="status">{notice}</p>}
          {(error || auth.error) && (
            <p className="error">{error || auth.error}</p>
          )}

          {bySubject.map((group) => (
            <section key={group[0].subjectKey}>
              <h2>
                {group[0].subjectName}{" "}
                <span className="muted">
                  · {group.length === 1 ? "1 paper" : `${group.length} papers`}
                </span>
              </h2>
              <div className="card">
                <span className="pill">Topics that come back</span>
                <ul>
                  {topicFrequency(group)
                    .slice(0, 8)
                    .map((f) => (
                      <li key={f.topic}>
                        {f.topic} —{" "}
                        <strong>
                          {f.papers === 1 ? "1 paper" : `${f.papers} papers`}
                        </strong>
                      </li>
                    ))}
                </ul>
              </div>
              {group.map((paper) => (
                <details key={paper.id} className="card">
                  <summary>
                    <strong>{paper.title || "Untitled paper"}</strong>
                    {paper.year && (
                      <span className="muted"> · {paper.year}</span>
                    )}
                    <span className="muted">
                      {" "}
                      · {paper.questions.length} questions
                    </span>
                  </summary>
                  <ol>
                    {paper.questions.map((q, i) => (
                      <li key={i}>
                        {q.text} <span className="muted">({q.topic})</span>
                      </li>
                    ))}
                  </ol>
                  <button
                    type="button"
                    className="btn small danger"
                    onClick={() => remove(paper)}
                  >
                    Delete this paper
                  </button>
                </details>
              ))}
            </section>
          ))}
        </>
      )}
    </main>
  );
}
