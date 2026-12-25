import { PARENT_LINKS_TABLE } from "@shared/parentReport";
import { t } from "@/i18n";
import { getApiBaseUrl } from "./api";
import { randomToken } from "./shareClass";
import { supabase } from "./supabase";

function db() {
  if (!supabase) throw new Error(t().api.accountsOff);
  return supabase;
}

function linkFor(token: string): string {
  const site = getApiBaseUrl();
  if (!site) throw new Error(t().common.siteNotSet);
  return `${site.replace(/\/+$/, "")}/p/${token}`;
}

/** The student's parent report link, or null when they have not created one. */
export async function currentParentLink(): Promise<string | null> {
  const { data, error } = await db().from(PARENT_LINKS_TABLE).select("token").maybeSingle();
  if (error) throw new Error(t().parent.couldNotLoad);
  return data?.token ? linkFor(data.token) : null;
}

/** Creates the link (one per student). Throws an Error safe to show. */
export async function createParentLink(): Promise<string> {
  const existing = await currentParentLink();
  if (existing) return existing;
  const token = randomToken();
  const { error } = await db().from(PARENT_LINKS_TABLE).insert({ token });
  if (error) throw new Error(t().parent.couldNotCreate);
  return linkFor(token);
}

/** Closes the link at once: the report page stops working. */
export async function stopParentLink(): Promise<void> {
  const { data } = await db().auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new Error(t().api.sessionExpired);
  const { error } = await db().from(PARENT_LINKS_TABLE).delete().eq("user_id", userId);
  if (error) throw new Error(t().parent.couldNotStop);
}
