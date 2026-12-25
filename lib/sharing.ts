/** Sharing a class's notes with classmates through a private link. */
export const CLASS_SHARES_TABLE = "class_shares";

/** Links look like https://<site>/s/<token>; the token is long and random, so it cannot be guessed. */
export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,64}$/;

export function shareUrl(siteUrl: string, token: string): string {
  return `${siteUrl.replace(/\/+$/, "")}/s/${token}`;
}

/** The app's own link, which opens the shared class straight in FocusNotes. */
export function appShareUrl(token: string): string {
  return `focusnotes://shared/${token}`;
}

export type SharePreview = {
  title: string;
  subject: string;
  createdAt: string;
  summary: string;
};
