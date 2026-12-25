import { getRandomBytes } from "expo-crypto";
import { CLASS_SHARES_TABLE, shareUrl, type SharePreview } from "@shared/sharing";
import { t } from "@/i18n";
import { getApiBaseUrl } from "./api";
import { AccountClassSource } from "./classSources";
import { classStore } from "./classStore";
import { supabase } from "./supabase";

/** A random 32-character token: long enough that a link cannot be guessed. */
export function randomToken(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  return Array.from(getRandomBytes(32), (b) => alphabet[b % 64]).join("");
}

function db() {
  if (!supabase) throw new Error(t().api.accountsOff);
  return supabase;
}

/** The link of a class already shared, or null. */
export async function existingShare(classId: string): Promise<string | null> {
  const { data } = await db().from(CLASS_SHARES_TABLE).select("token").eq("class_id", classId).maybeSingle();
  const site = getApiBaseUrl();
  return data?.token && site ? shareUrl(site, data.token) : null;
}

/** Creates the share link of a class (or returns the existing one). Throws an Error safe to show. */
export async function createShare(classId: string): Promise<string> {
  const site = getApiBaseUrl();
  if (!site) throw new Error(t().common.siteNotSet);
  const existing = await existingShare(classId);
  if (existing) return existing;
  const token = randomToken();
  const { error } = await db().from(CLASS_SHARES_TABLE).insert({ token, class_id: classId });
  if (error) throw new Error(t().sharing.couldNotShare);
  return shareUrl(site, token);
}

/** Closes the link. Copies classmates already saved stay theirs. */
export async function stopShare(classId: string): Promise<void> {
  const { error } = await db().from(CLASS_SHARES_TABLE).delete().eq("class_id", classId);
  if (error) throw new Error(t().sharing.couldNotStop);
}

/** What a share link holds, or null when it no longer works. */
export async function previewShare(token: string): Promise<SharePreview | null> {
  const { data, error } = await db().rpc("shared_class_preview", { share_token: token });
  if (error) throw new Error(t().sharing.couldNotOpen);
  const row = Array.isArray(data) ? data[0] : null;
  return row ? { title: row.title, subject: row.subject, createdAt: row.created_at, summary: row.summary ?? "" } : null;
}

/** Saves a copy of a shared class into the student's account, adds it to their list, and returns its id. */
export async function saveShared(token: string): Promise<string> {
  const client = db();
  const { data, error } = await client.rpc("save_shared_class", { share_token: token });
  if (error || typeof data !== "string") throw new Error(error?.code === "P0002" ? t().sharing.linkGone : t().sharing.couldNotSave);
  if (!classStore.find(data)) {
    const { ready } = await new AccountClassSource(client).check([data]);
    if (ready[0]) classStore.add(ready[0]);
  }
  return data;
}
