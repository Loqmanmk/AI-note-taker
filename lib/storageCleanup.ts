/**
 * Just what this needs from a Supabase client. The app and the website each bundle their own copy of
 * the Supabase library, so a structural type works with both.
 */
type StorageClient = {
  storage: {
    from(bucket: string): {
      list(
        path: string,
        options: { limit: number },
      ): PromiseLike<{ data: { name: string }[] | null; error: unknown }>;
      remove(paths: string[]): PromiseLike<{ error: unknown }>;
    };
  };
};

/** Deletes every file in a student's own folder of a bucket (storage is not cleared with the account). */
export async function removeUserFolder(
  supabase: StorageClient,
  bucket: string,
  userId: string,
): Promise<void> {
  // Removing changes the listing, so list from the start each time, up to a sane number of rounds.
  for (let round = 0; round < 20; round++) {
    const { data, error } = await supabase.storage
      .from(bucket)
      .list(userId, { limit: 1000 });
    if (error || !data?.length) return;
    const { error: removeError } = await supabase.storage
      .from(bucket)
      .remove(data.map((file) => `${userId}/${file.name}`));
    if (removeError) return;
  }
}
