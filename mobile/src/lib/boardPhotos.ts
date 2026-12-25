import AsyncStorage from "@react-native-async-storage/async-storage";
import type { SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "expo-crypto";
import { Directory, File as LocalFile, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { AppState, Platform } from "react-native";
import { z } from "zod";
import { BOARD_PHOTOS_BUCKET, CLASS_PHOTOS_TABLE, boardPhotoPath, type BoardPhoto } from "@shared/photos";
import { t } from "@/i18n";
import { supabase } from "./supabase";

/** A photo kept on the phone, with when it was taken in the class (seconds from the start). */
export type LocalPhoto = { uri: string; atSeconds: number };

/** Photos need an account (they are stored in it) and a camera (not in the browser preview). */
export const photosAvailable = Boolean(supabase) && Platform.OS !== "web";

/** Keeps a copy with the app: the camera's own file is in a cache the phone may clear. */
function keep(uri: string): string {
  const folder = new Directory(Paths.document, "board-photos");
  if (!folder.exists) folder.create();
  const copy = new LocalFile(folder, `${Date.now()}-${randomUUID().slice(0, 8)}.jpg`);
  new LocalFile(uri).copy(copy);
  return copy.uri;
}

export function deleteLocalPhoto(uri: string) {
  if (Platform.OS === "web") return;
  try {
    const file = new LocalFile(uri);
    if (file.exists) file.delete();
  } catch {
    // Only costs space.
  }
}

/** Opens the camera. Returns the photo kept on the phone, or null if the student cancelled. */
export async function takePhoto(): Promise<string | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) throw new Error(t().photos.cameraDenied);
  // Quality 0.5 keeps a board readable at about 0.5 to 1.5 MB.
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.5, exif: false });
  const asset = result.canceled ? undefined : result.assets[0];
  return asset ? keep(asset.uri) : null;
}

const ItemSchema = z.object({ userId: z.string(), classId: z.string(), uri: z.string(), atSeconds: z.number() });
type Item = z.infer<typeof ItemSchema>;
const STORAGE_KEY = "focusnotes.photoUploads.v1";

/**
 * Board photos waiting to be stored in the student's account. They stay on the phone until stored,
 * so a lost connection never loses one; sending resumes when the app opens or comes back.
 */
class PhotoUploads {
  private items: Item[] = [];
  private userId: string | null = null;
  private loaded: Promise<void> | undefined;
  private running = false;
  private version = 0;
  private readonly listeners = new Set<() => void>();

  constructor() {
    AppState.addEventListener("change", (state) => {
      if (state === "active") void this.process();
    });
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Changes each time a photo is stored or added, so screens know to look again. */
  getVersion = () => this.version;

  /** Photos of a class still on the phone, to show them before they are stored. */
  pending(classId: string): LocalPhoto[] {
    return this.items.filter((i) => i.classId === classId).map(({ uri, atSeconds }) => ({ uri, atSeconds }));
  }

  async setUser(userId: string | null) {
    this.userId = userId;
    await this.load();
    void this.process();
  }

  async add(userId: string, classId: string, photos: LocalPhoto[]) {
    await this.load();
    this.save([...this.items, ...photos.map((p) => ({ userId, classId, ...p }))]);
    void this.process();
  }

  forgetUser(userId: string) {
    for (const item of this.items.filter((i) => i.userId === userId)) deleteLocalPhoto(item.uri);
    this.save(this.items.filter((i) => i.userId !== userId));
  }

  private async process() {
    if (this.running || !supabase || !this.userId) return;
    this.running = true;
    try {
      for (const item of this.items.filter((i) => i.userId === this.userId)) {
        const outcome = await upload(supabase, item);
        if (outcome === "retry") return; // Offline: try again when the app comes back.
        deleteLocalPhoto(item.uri);
        this.save(this.items.filter((i) => i !== item));
      }
    } finally {
      this.running = false;
    }
  }

  private load(): Promise<void> {
    this.loaded ??= AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        const parsed = z.array(ItemSchema).safeParse(JSON.parse(raw ?? "[]"));
        if (parsed.success) this.items = parsed.data;
      })
      .catch(() => {});
    return this.loaded;
  }

  private save(items: Item[]) {
    this.items = items;
    this.version++;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items)).catch(() => {});
    this.listeners.forEach((l) => l());
  }
}

/** Stores one photo. "drop" when it can never be stored (its class was deleted, or the file is gone). */
async function upload(client: SupabaseClient, item: Item): Promise<"done" | "drop" | "retry"> {
  const file = new LocalFile(item.uri);
  if (!file.exists) return "drop";
  const path = boardPhotoPath(item.userId, item.classId, randomUUID());
  const stored = await client.storage
    .from(BOARD_PHOTOS_BUCKET)
    .upload(path, await file.bytes(), { contentType: "image/jpeg", upsert: false });
  if (stored.error) return "retry";
  const { error } = await client.from(CLASS_PHOTOS_TABLE).insert({
    user_id: item.userId,
    class_id: item.classId,
    path,
    taken_at_seconds: Math.max(0, Math.min(86_400, Math.round(item.atSeconds))),
  });
  if (!error) return "done";
  await client.storage.from(BOARD_PHOTOS_BUCKET).remove([path]).catch(() => {});
  // 23503: the class no longer exists. Anything else may be a passing problem.
  return error.code === "23503" || error.code === "42501" ? "drop" : "retry";
}

export const photoUploads = new PhotoUploads();

/** The stored photos of a class, oldest first, with links valid for an hour. */
export async function loadClassPhotos(client: SupabaseClient, classId: string): Promise<BoardPhoto[]> {
  const { data, error } = await client
    .from(CLASS_PHOTOS_TABLE)
    .select("id, path, taken_at_seconds")
    .eq("class_id", classId)
    .order("taken_at_seconds");
  if (error || !data?.length) return [];
  const signed = await client.storage.from(BOARD_PHOTOS_BUCKET).createSignedUrls(
    data.map((r) => r.path),
    3600,
  );
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  return data.flatMap((r) => {
    const url = urls.get(r.path);
    return url ? [{ id: r.id, url, atSeconds: r.taken_at_seconds }] : [];
  });
}

/** Deletes a class's photo files (their rows go with the class). */
export async function removeClassPhotos(client: SupabaseClient, classId: string): Promise<void> {
  const { data } = await client.from(CLASS_PHOTOS_TABLE).select("path").eq("class_id", classId);
  if (data?.length) await client.storage.from(BOARD_PHOTOS_BUCKET).remove(data.map((r) => r.path)).catch(() => {});
}
