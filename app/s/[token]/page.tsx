"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { useAuth } from "@/hooks/useAuth";
import { getSupabase } from "@/lib/client/supabase";
import {
  SHARE_TOKEN_PATTERN,
  appShareUrl,
  type SharePreview,
} from "@/lib/sharing";

/**
 * Where a classmate's share link lands. Shows the class (title, subject, date, summary only), opens it
 * in the FocusNotes app, or saves a copy into the visitor's account when they are signed in here.
 */
export default function SharedClassPage() {
  const { token } = useParams<{ token: string }>();
  const auth = useAuth();
  const valid = typeof token === "string" && SHARE_TOKEN_PATTERN.test(token);
  const [preview, setPreview] = useState<SharePreview | null | undefined>(
    valid ? undefined : null,
  );
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    const supabase = getSupabase();
    if (!valid || !supabase) return;
    let active = true;
    supabase
      .rpc("shared_class_preview", { share_token: token })
      .then(({ data, error: rpcError }) => {
        if (!active) return;
        const row = Array.isArray(data) ? data[0] : null;
        if (rpcError || !row) return setPreview(null);
        setPreview({
          title: row.title,
          subject: row.subject,
          createdAt: row.created_at,
          summary: row.summary ?? "",
        });
      });
    return () => {
      active = false;
    };
  }, [token, valid]);

  async function save() {
    const supabase = getSupabase();
    if (!supabase) return;
    setState("saving");
    setError("");
    const { error: rpcError } = await supabase.rpc("save_shared_class", {
      share_token: token,
    });
    if (rpcError) {
      setError("Could not save these notes. Try again.");
      setState("idle");
    } else setState("saved");
  }

  return (
    <main className="shell legal">
      <AppHeader />
      <h1>Shared notes</h1>
      {preview === undefined ? (
        <p className="muted">Loading…</p>
      ) : preview === null ? (
        <p className="warn">
          This link no longer works. Ask your classmate for a new one.
        </p>
      ) : (
        <>
          <div className="card">
            <span className="pill">
              {preview.subject} ·{" "}
              {new Date(preview.createdAt).toLocaleDateString(undefined, {
                day: "numeric",
                month: "long",
              })}
            </span>
            <h2>{preview.title}</h2>
            <p>{preview.summary}</p>
          </div>
          <p>
            A classmate shared these notes with you. Save a copy to find them in
            your FocusNotes classes, with the quiz and the daily review.
          </p>
          <p>
            <a className="btn primary" href={appShareUrl(token)}>
              Open in the FocusNotes app
            </a>
          </p>
          {auth.enabled && !auth.loading && (
            <>
              {state === "saved" ? (
                <p role="status">
                  Saved. Open FocusNotes on your phone: the notes are in your
                  classes.
                </p>
              ) : auth.session ? (
                <button
                  type="button"
                  className="btn"
                  onClick={save}
                  disabled={state === "saving"}
                  aria-busy={state === "saving"}
                >
                  {state === "saving"
                    ? "Saving…"
                    : `Save to my account (${auth.session.user.email})`}
                </button>
              ) : (
                <p className="muted">
                  No app on this device?{" "}
                  <button type="button" className="link" onClick={auth.signIn}>
                    Sign in with Google
                  </button>{" "}
                  to save a copy to your account instead.
                </p>
              )}
            </>
          )}
          {error && <p className="error">{error}</p>}
        </>
      )}
    </main>
  );
}
