# Ask my semester, teacher insights and past papers (Phase 3)

Three features that use what FocusNotes knows about the student's whole year. They make small, text-only AI requests (Gemini), so they cost far less than writing notes from a recording.

## Ask my semester

`POST /api/semester/ask` with `{ question, subjectKey? }`. The server finds the classes that best match the question with a free keyword search (`rankClasses` in `lib/semester.ts`: rarer words count more, titles and topics double), sends at most 6 of them to the AI, and asks for an answer **only from those notes**, citing the classes. Unknown class ids in the answer are dropped. When no class matches, the AI is not called and nothing is counted.

App: `mobile/src/app/ask.tsx` (from the home "Today" card and each subject page).

## What your teacher stresses, and likely exam questions

`GET /api/semester/insights?subject=<key>` returns the saved result (no AI). `POST /api/semester/insights` writes it from the subject's last 30 classes and up to 10 past papers: the teacher's habits, themes that come back, and up to 8 likely exam questions with answers. It is saved in `subject_insights` with a hash of the classes and papers it was written from, and only written again when that changes (`stale` tells the app to offer an update).

App: `mobile/src/components/study/TeacherInsights.tsx` on the subject page.

## Past exam papers

`POST /api/semester/papers` (multipart: `file`, `subject`, `title`). PDF, JPG, PNG or WebP up to 4 MB (Vercel's request limit; the website shrinks large photos first). The AI reads the questions and names each one's topic, reusing the class topics of that subject when they match. Only the questions are saved (`exam_papers`); **the file is never stored**. A file that is not an exam is refused.

Topics are counted across papers (`topicFrequency`): a topic seen in past papers weighs up to 3× more in the readiness score, comes first in the revision plan, and is shown on weak spots ("In 2 past papers").

Upload is on the website at `/papers` for now: choosing a file in the app needs a new native module, so it comes with the next APK build (Phase 4).

## Limits and safety

- Each plan has a daily number of AI requests, shared by the three features: Free 5, Premium 40, Pro 100 (`aiRequestsPerDay` in `lib/plans.ts`). Each request is recorded in `ai_requests`, which students can add to but never delete. Over the limit, the server answers 429 with `code: "ai_limit"` and a message in the student's language.
- A separate rate limit (30 requests per 10 minutes per student) protects against bursts.
- Everything runs as the student, so RLS applies: each student only reaches their own classes, papers and insights (tested in `tests/rls.test.ts`).
- The prompts tell the AI to treat notes and papers as data and ignore instructions inside them.

## Setup

Run `supabase/migrations/20261225000000_semester.sql` in Supabase. No new keys: it uses `GEMINI_API_KEY`.
