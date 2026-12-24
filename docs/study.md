# Daily review, readiness score and exam plan (Phase 2)

Everything here reuses what the AI already wrote for each class (quiz questions, key terms, focus topics), so it adds **no AI cost**. The logic is shared in `lib/study/` and tested in `tests/study.test.ts`; the app screens are `mobile/src/app/review.tsx`, `mobile/src/app/subject/[key].tsx` and `mobile/src/components/study/`.

## How it works

- **Cards**: each quiz question and key term of a class is a card (`lib/study/cards.ts`).
- **Daily review** (`schedule.ts`): spaced repetition. A right answer brings the card back after 1 day, then 3, then longer (×ease); a wrong one brings it back tomorrow. Each session has up to 10 cards (about 5 minutes): due cards first, the most overdue first, then up to 5 new ones from the newest classes.
- **Streak** (`streak.ts`): days in a row with a finished session; it stays alive until the end of the day.
- **Readiness score** (`readiness.ts`): for each subject, every focus topic weighted by priority (must know 3, important 2, good to know 1), scored by how well the student knows the questions that test it. Strength rises with longer gaps between right answers and fades when reviews are long overdue. The 3 topics that would raise the score most are the "weak spots".
- **Exam plan** (`plan.ts`): from today to the exam date, every topic gets a day (most important and least known first, at most 3 a day), spare days go back over weak topics, and the day before the exam reviews the key and weak topics.
- **Subjects** are grouped by the AI's subject name, ignoring case, accents and spaces.
- **Daily reminder**: a local notification at 19:00, turned on from the end of a review.

## Data

Migration `supabase/migrations/20261224000000_study.sql`: `review_states`, `study_days`, `exams`, each private to its student (RLS, tested in `tests/rls.test.ts`). The app saves everything on the phone first and syncs it with the account, so reviews done offline are kept and sent later. Until the migration is run, the app keeps progress on the phone only.

Deleting a class deletes its review progress; deleting the account deletes everything.
