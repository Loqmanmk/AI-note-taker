# Board photos, sharing with classmates, past papers from the phone (Phase 4)

This phase adds two native modules (`expo-image-picker`, `expo-document-picker`), so it needs **a new APK build**; updates sent before that build do not reach phones with the old APK.

## Board photos

- While recording, "Photo of the board" opens the camera; the recording goes on. Each photo is timed at the moment the button was pressed and kept in the app's own folder (`mobile/src/lib/boardPhotos.ts`).
- The photos travel with the recording in the send queue. Once the notes are saved, they are handed to `photoUploads`, which stores each one in the private `board-photos` bucket (`<userId>/<classId>-<id>.jpg`) and records it in `class_photos`. A photo stays on the phone until stored, and sending resumes when the app comes back.
- The class's Notes tab shows the photos with their time; tap one to see it full screen.
- Deleting a class deletes its photo files; deleting the account empties the student's folder (`lib/storageCleanup.ts`, used by the app and the website).
- Photos need an account; they are not available in the browser preview.

## Sharing with classmates

- The share button of a class opens a sheet: "With my classmates" creates a private link (`/s/<token>`, a random 32-character token in `class_shares`), or "Send the notes as text".
- Anyone with the link sees only the title, subject, date and summary (`shared_class_preview`). A signed-in classmate saves a **copy** of the notes into their own account (`save_shared_class`); saving twice gives the same copy. The recording, photos, progress and name are never shared.
- The website page `/s/<token>` opens the app (`focusnotes://shared/<token>`, screen `mobile/src/app/shared/[token].tsx`) or saves the copy from the browser.
- Stopping the share closes the link; copies already saved stay with the classmates.
- A saved copy costs no AI and does not count in the month's classes.

## Past papers from the phone

The subject page's "Add a past paper" opens `mobile/src/app/papers.tsx`: take a photo, choose a photo, or choose a PDF (up to 4 MB), sent to `/api/semester/papers` (see `docs/semester.md`). The server accepts the file type from its name when the phone does not send it. The website page `/papers` still works.

## Setup

1. Run `supabase/migrations/20261226000000_photos_and_sharing.sql` in Supabase.
2. Build a new APK: `npx eas-cli@latest build --platform android --profile preview`.
