import { useEffect, useState } from "react";
import { Modal, Pressable, Share, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { studyPackToMarkdown } from "@shared/markdown";
import type { SavedClass } from "@shared/schema";
import { useT } from "@/i18n";
import { createShare, existingShare, stopShare } from "@/lib/shareClass";
import { supabase } from "@/lib/supabase";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Button, Txt } from "../ui";

/** Share a class: a link classmates can save into their own FocusNotes, or the notes as text. */
export function ShareSheet({ saved, onClose }: { saved: SavedClass; onClose: () => void }) {
  const m = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const canLink = Boolean(supabase) && !saved.demo;
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!canLink) return;
    let active = true;
    existingShare(saved.id)
      .then((url) => active && setLink(url))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [canLink, saved.id]);

  async function shareLink() {
    setBusy(true);
    setError("");
    try {
      const url = link ?? (await createShare(saved.id));
      setLink(url);
      await Share.share({ message: m.sharing.message(saved.pack.title, url) });
    } catch (err) {
      setError(err instanceof Error ? err.message : m.common.somethingWrong);
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    setBusy(true);
    setError("");
    try {
      await stopShare(saved.id);
      setLink(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : m.common.somethingWrong);
    } finally {
      setBusy(false);
    }
  }

  function shareText() {
    Share.share({ title: saved.pack.title, message: studyPackToMarkdown(saved.pack) }).catch(() => {});
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={m.common.close} />
      <View style={[styles.sheet, { backgroundColor: theme.card, paddingBottom: insets.bottom + spacing.lg }]}>
        <Txt variant="heading">{m.sharing.title}</Txt>
        {canLink && (
          <View style={[styles.option, { backgroundColor: theme.primarySoft }]}>
            <Txt variant="bodyStrong">{m.sharing.withClassmates}</Txt>
            <Txt variant="small">{link ? m.sharing.linkOn : m.sharing.explain}</Txt>
            <Button kind="primary" icon="people" label={link ? m.sharing.sendLinkAgain : m.sharing.createLink} loading={busy} onPress={shareLink} />
            {link && <Button kind="ghost" icon="close-circle-outline" label={m.sharing.stop} disabled={busy} onPress={stop} />}
          </View>
        )}
        <Button icon="document-text-outline" label={m.sharing.asText} onPress={shareText} />
        {error !== "" && <Txt color={theme.high}>{error}</Txt>}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(10, 8, 20, 0.45)" },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, gap: spacing.md },
  option: { borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
});
