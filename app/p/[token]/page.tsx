import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import {
  REPORT_TEXT,
  reportLanguage,
  type ReportLanguage,
} from "@/lib/parentReportText";
import { loadParentReport } from "@/lib/server/parentReportLoader";

// A private page: never indexed, never cached.
export const metadata: Metadata = {
  title: "FocusNotes",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

const LOCALES: Record<ReportLanguage, string> = {
  fr: "fr-MA",
  ar: "ar-MA",
  en: "en-GB",
};

/** The weekly report a student shares with a parent through a private link. */
export default async function ParentReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { token } = await params;
  const { lang } = await searchParams;
  const language = reportLanguage(
    lang,
    (await headers()).get("accept-language"),
  );
  const t = REPORT_TEXT[language];
  const colon = language === "fr" ? " :" : ":";
  const result = await loadParentReport(token);
  const date = (day: string, long = false) =>
    new Date(`${day}T12:00:00Z`).toLocaleDateString(LOCALES[language], {
      day: "numeric",
      month: long ? "long" : "short",
      timeZone: "UTC",
    });

  return (
    <main
      className="shell report"
      dir={language === "ar" ? "rtl" : "ltr"}
      lang={language}
    >
      <nav className="report-langs" aria-label="Language">
        {(["fr", "ar", "en"] as const).map((l) => (
          <Link
            key={l}
            href={`/p/${token}?lang=${l}`}
            aria-current={l === language ? "page" : undefined}
          >
            {l === "fr" ? "Français" : l === "ar" ? "العربية" : "English"}
          </Link>
        ))}
      </nav>
      <p className="report-brand">FocusNotes</p>

      {result.status !== "ok" ? (
        <p className="warn">
          {result.status === "not_found"
            ? t.gone
            : result.status === "needs_plan"
              ? t.needsPlan
              : t.unavailable}
        </p>
      ) : (
        <>
          <h1>{t.title}</h1>
          <p className="muted">
            {t.week(
              date(result.report.week.from, true),
              date(result.report.week.to, true),
            )}
          </p>

          <div className="report-stats">
            <div className="card">
              <span className="pill">{t.classes}</span>
              <strong>{result.report.classes}</strong>
            </div>
            <div className="card">
              <span className="pill">{t.time}</span>
              <strong>{t.hours(result.report.minutesRecorded)}</strong>
            </div>
            <div className="card">
              <span className="pill">{t.reviewDays}</span>
              <strong>{t.outOfWeek(result.report.reviewDays)}</strong>
            </div>
            <div className="card">
              <span className="pill">{t.streak}</span>
              <strong>{t.days(result.report.streak)}</strong>
            </div>
          </div>
          <p>
            {result.report.accuracy === null
              ? t.noReview
              : t.accuracy(result.report.accuracy, result.report.cardsReviewed)}
          </p>
          {result.report.subjectsThisWeek.length > 0 && (
            <p>
              <strong>
                {t.subjectsThisWeek}
                {colon}
              </strong>{" "}
              {result.report.subjectsThisWeek.join(" · ")}
            </p>
          )}

          <h2>{t.subjects}</h2>
          {result.report.subjects.length === 0 && (
            <p className="muted">{t.none}</p>
          )}
          {result.report.subjects.map((subject) => (
            <div key={subject.name} className="card">
              <div className="report-subject">
                <strong>{subject.name}</strong>
                <span>{t.ready(subject.readiness)}</span>
              </div>
              <div
                className="report-bar"
                role="progressbar"
                aria-valuenow={subject.readiness}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <span style={{ width: `${subject.readiness}%` }} />
              </div>
              {subject.exam && (
                <p className="report-exam">
                  {t.exam(subject.exam.daysLeft)} ·{" "}
                  {date(subject.exam.date, true)}
                </p>
              )}
              {subject.weakTopics.length > 0 && (
                <p className="muted">
                  {t.toWork}
                  {colon} {subject.weakTopics.join(" · ")}
                </p>
              )}
            </div>
          ))}
          <p className="muted report-note">{t.privacy}</p>
        </>
      )}
    </main>
  );
}
