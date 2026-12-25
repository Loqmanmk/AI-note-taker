import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import type { SharePreview } from "@shared/sharing";
import { SHARE_TOKEN_PATTERN } from "@shared/sharing";
import { Button, Card, IconBubble, Txt } from "@/components/ui";
import { currentLocale, useT } from "@/i18n";
import { previewShare, saveShared } from "@/lib/shareClass";
import { spacing, useTheme } from "@/lib/theme";

/** Opened from a classmate's link (focusnotes://shared/<token>): shows the class and saves a copy. */
export default function SharedClassScreen() {
  const m = useT();
  const theme = useTheme();
  const router = useRouter();
  const { token } = useLocalSearchParams<{ token: string }>();
  const valid = typeof token === "string" && SHARE_TOKEN_PATTERN.test(token);
  const [preview, setPreview] = useState<SharePreview | null | undefined>(valid ? undefined : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!valid) return;
    let active = true;
    previewShare(token)
      .then((p) => active && setPreview(p))
      .catch((err) => {
        if (!active) return;
        setPreview(null);
        setError(err instanceof Error ? err.message : m.common.somethingWrong);
      });
    return () => {
      active = false;
    };
  }, [token, valid, m]);

  async function save() {
    setSaving(true);
    setError("");
    try {
      const id = await saveShared(token);
      router.replace({ pathname: "/class/[id]", params: { id } });
    } catch (err) {
      setError(err instanceof Error ? err.message : m.common.somethingWrong);
      setSaving(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Stack.Screen options={{ title: m.sharing.receivedTitle }} />
      {preview === undefined ? (
        <ActivityIndicator style={styles.loading} />
      ) : preview === null ? (
        <View style={styles.center}>
          <IconBubble name="link-outline" color={theme.muted} background={theme.cardAlt} size={56} />
          <Txt tone="muted" style={styles.centerText}>
            {error || m.sharing.linkGone}
          </Txt>
        </View>
      ) : (
        <>
          <Card style={styles.card}>
            <Txt variant="caption">
              {preview.subject} · {new Date(preview.createdAt).toLocaleDateString(currentLocale(), { day: "numeric", month: "long" })}
            </Txt>
            <Txt variant="title">{preview.title}</Txt>
            <Txt>{preview.summary}</Txt>
          </Card>
          <Txt variant="small">{m.sharing.receivedExplain}</Txt>
          <Button kind="primary" icon="download-outline" label={m.sharing.save} loading={saving} onPress={save} />
          {error !== "" && <Txt color={theme.high}>{error}</Txt>}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: spacing.lg, gap: spacing.md },
  loading: { marginTop: spacing.xxl },
  center: { alignItems: "center", gap: spacing.md, paddingTop: spacing.xxl },
  centerText: { textAlign: "center" },
  card: { gap: spacing.sm },
});
