import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { DELETE_ACCOUNT_PATH, LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: `Privacy policy · ${LEGAL.appName}` };

export default function PrivacyPage() {
  return (
    <main className="shell legal">
      <AppHeader />
      <h1>Privacy policy</h1>
      <p className="muted">Last updated: {LEGAL.lastUpdated}</p>

      <p>
        {LEGAL.appName} turns a recording of your class into notes, a summary, a list of what to focus on and a quiz.
        This page explains what data we use to do that, who handles it, and how you can delete it. {LEGAL.appName} is
        run by {LEGAL.owner}.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Your Google account name and email address</strong>, when you sign in with Google. We use them only
          to keep your classes in your account.
        </li>
        <li>
          <strong>Your class recordings</strong>, and the moments you mark with “I’m lost”, when you choose to create
          notes.
        </li>
        <li>
          <strong>The notes created from them</strong>: title, subject, summary, notes, focus topics, quiz and
          re-explanations.
        </li>
        <li>
          <strong>Photos of the board</strong> you take while recording, with the minute they were taken. They are
          stored in a private folder of your account that only you can read, and deleted with the class or your
          account.
        </li>
        <li>
          <strong>Notes you share</strong>: when you create a share link for a class, anyone with the link can see
          its title, subject, date and summary, and a signed-in user can save a copy of its notes in their own
          account. Your recording, photos, progress and name are never shared. You can stop sharing at any time;
          copies already saved stay with the people who saved them.
        </li>
        <li>
          <strong>The report for your parents</strong>, if you create its link (Premium and Pro): anyone with the
          link sees this week&apos;s classes recorded and class time, review days, streak and right answers, your
          readiness for each subject, the topics to work on and your upcoming exams. It never shows your notes,
          recordings, photos, answers or questions. We store nothing about your parents. You can stop it at any
          time, and it stops on its own if your plan no longer includes it.
        </li>
        <li>
          <strong>Your study progress</strong>: your review answers, study days (streak) and the exam dates you set.
        </li>
        <li>
          <strong>Questions you ask about your classes</strong> (“Ask my semester”) and the analysis of a subject
          (“What your teacher stresses”). Questions are sent with the notes of the classes that answer them to our AI
          provider; the question itself is not saved, only that one was asked, to apply your plan&apos;s daily limit.
        </li>
        <li>
          <strong>Past exam papers you add</strong>: the file is sent to our AI provider to read its questions, then
          deleted. Only the questions and their topics are kept in your account, until you delete them.
        </li>
        <li>
          <strong>Your plan and how many classes you sent this month</strong>, with their length, to apply your
          plan&apos;s limits. Payments are handled by our payment provider: we never see your card.
        </li>
        <li>
          <strong>Error reports</strong> when the app crashes or hits an error: what went wrong, your phone model,
          Android version, app version and an anonymous account number. They never include your name, email,
          recordings or notes. We use them only to fix problems.
        </li>
        <li>
          <strong>Your settings</strong>, such as the language of your notes and of the app, stored on your phone.
        </li>
      </ul>
      <p>We do not collect your location or your contacts, and we do not show advertising.</p>

      <h2>How recordings are handled</h2>
      <ul>
        <li>A recording is kept on your phone until its notes are saved, then deleted from your phone.</li>
        <li>
          To write the notes, the recording is uploaded to your private storage folder, which only your account can
          read, and sent to our AI provider. It is deleted from our storage as soon as the notes are written, whether
          that succeeds or fails, and deleted from the AI provider right after use.
        </li>
        <li>Your notes are kept in your account until you delete them or delete your account.</li>
      </ul>

      <h2>Who handles your data</h2>
      <p>We use these services to run {LEGAL.appName}. They process data only to provide their service to us:</p>
      <ul>
        <li>
          <strong>Supabase</strong>: accounts, sign-in, your saved notes, and the temporary storage of recordings.
        </li>
        <li>
          <strong>Google (Gemini API)</strong>: listening to recordings, writing the notes, answering questions about
          your classes and reading past exam papers. Depending on the plan we
          use, Google’s terms may allow it to use the content sent to improve its products; we use a plan where it
          does not before {LEGAL.appName} is offered to the public.
        </li>
        <li>
          <strong>Groq</strong>: turning recordings into text (speech-to-text), so the notes can be written from the
          text. The recording is sent only for that, and is not kept by us after your notes are written.
        </li>
        <li>
          <strong>Vercel</strong>: hosting of our website and server.
        </li>
        <li>
          <strong>Sentry</strong>: receiving the app&apos;s error reports, so we can fix crashes.
        </li>
        <li>
          <strong>Paddle</strong>: selling paid plans on our website, as our reseller. Paddle receives your payment
          details and email address to process payments, taxes and refunds; we never see your card. We only receive
          your plan, its status and its end date.
        </li>
        <li>
          <strong>Google Sign-In</strong>: confirming your identity when you sign in.
        </li>
      </ul>
      <p>We do not sell your data.</p>

      <h2>Recording other people</h2>
      <p>
        A class recording can contain the voice of your teacher and classmates. Only record when you are allowed to,
        and follow the rules of your school and the law where you are.
      </p>

      <h2>Your rights</h2>
      <ul>
        <li>
          <strong>Delete a class</strong>: press and hold it in the app.
        </li>
        <li>
          <strong>Delete your account</strong> and everything in it: in the app, open your account and choose “Delete
          my account”, or use <Link href={DELETE_ACCOUNT_PATH}>this page</Link>. It is permanent and immediate.
        </li>
        <li>
          <strong>Ask about your data</strong>, or ask for a copy: write to {LEGAL.contactEmail}.
        </li>
      </ul>
      <p>
        These rights follow the data protection law of {LEGAL.country}, and the GDPR for users in the European Union.
      </p>

      <h2>Children</h2>
      <p>
        {LEGAL.appName} is meant for students old enough to have their own Google account under Google’s rules in their
        country.
      </p>

      <h2>Changes</h2>
      <p>If this policy changes, we update this page and its date.</p>

      <h2>Contact</h2>
      <p>{LEGAL.contactEmail}</p>
    </main>
  );
}
