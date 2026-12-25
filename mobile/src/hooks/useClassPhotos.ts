import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { BoardPhoto } from "@shared/photos";
import { loadClassPhotos, photoUploads, photosAvailable } from "@/lib/boardPhotos";
import { supabase } from "@/lib/supabase";

/** The board photos of a class: those stored in the account, then those still on the phone. Oldest first. */
export function useClassPhotos(classId: string | undefined): BoardPhoto[] {
  const version = useSyncExternalStore(photoUploads.subscribe, photoUploads.getVersion, photoUploads.getVersion);
  const [stored, setStored] = useState<BoardPhoto[]>([]);

  useEffect(() => {
    if (!classId || !supabase || !photosAvailable) return;
    let active = true;
    loadClassPhotos(supabase, classId)
      .then((photos) => active && setStored(photos))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [classId, version]);

  return useMemo(() => {
    // version changes whenever the pending photos do.
    void version;
    const pending = classId
      ? photoUploads.pending(classId).map((p, i) => ({ id: `local-${i}`, url: p.uri, atSeconds: p.atSeconds }))
      : [];
    return [...stored, ...pending].sort((a, b) => a.atSeconds - b.atSeconds);
  }, [stored, classId, version]);
}
