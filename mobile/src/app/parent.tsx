import { useEffect, useState } from "react";
import { Linking, ScrollView, Share, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useRouter } from "expo-router";
import { PLANS } from "@shared/plans";
import { Button, Card, IconBubble, Txt } from "@/components/ui";
import { usePlan } from "@/hooks/usePlan";
import { languageStore, useT } from "@/i18n";
import { createParentLink, currentParentLink, stopParentLink } from "@/lib/parentLink";
import { spacing, useTheme } from "@/lib/theme";

/**
 * The weekly report a student can give a parent: a private link they create (their consent), send
 * themselves, and can stop at any time. It shows effort and progress, never notes or answers.
 */
export default function ParentReportScreen() {
  const m = useT();
  const theme = useTheme();
  const router = useRouter();
  const plan = usePlan().status?.plan;
  const included = plan ? PLANS[plan].parentReport : false;
  const [link, setLink] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!included) return;
    let active = true;
    currentParentLink()
      .then((l) => active && setLink(l))
      .catch((err) => {
        if (!active) return;
        setLink(null);
        setError(err instanceof Error ? err.message : m.common.somethingWrong);
      });
    return () => {
      active = false;
    };
  }, [included, m]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : m.common.somethingWrong);
    } finally {
      setBusy(false);
    }
  }

  const send = () =>
    run(async () => {
      const url = link ?? (await createParentLink());
      setLink(url);
      await Share.share({ message: m.parent.message(url) });
    });
  const stop = () =>
    run(async () => {
      await stopParentLink();
      setLink(null);
    });
  const lang = languageStore.getSnapshot();

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Stack.Screen options={{ title: m.parent.title }} />
      <View style={styles.head}>
        <IconBubble name="people" color={theme.primary} background={theme.primarySoft} size={56} />
        <Txt variant="heading" style={styles.center}>
          {m.parent.title}
        </Txt>
        <Txt variant="small" style={styles.center}>
          {m.parent.explain}
        </Txt>
      </View>

      <Card style={styles.card}>
        <Txt variant="caption">{m.parent.sees}</Txt>
        {m.parent.seesItems.map((item) => (
          <View key={item} style={styles.row}>
            <Ionicons name="checkmark-circle" size={18} color={theme.good} />
            <Txt style={styles.grow}>{item}</Txt>
          </View>
        ))}
        <Txt variant="caption" style={styles.gap}>
          {m.parent.neverSees}
        </Txt>
        {m.parent.neverItems.map((item) => (
          <View key={item} style={styles.row}>
            <Ionicons name="lock-closed" size={18} color={theme.muted} />
            <Txt style={styles.grow}>{item}</Txt>
          </View>
        ))}
      </Card>

      {plan && !included ? (
        <Card style={[styles.card, { backgroundColor: theme.primarySoft }]}>
          <Txt variant="bodyStrong">{m.parent.premiumOnly}</Txt>
          <Button kind="primary" icon="sparkles" label={m.plans.seePlans} onPress={() => router.push("/plans")} />
        </Card>
      ) : link === undefined ? null : (
        <>
          {link && (
            <Card style={[styles.card, { backgroundColor: theme.goodSoft }]}>
              <Txt variant="bodyStrong" color={theme.good}>
                {m.parent.on}
              </Txt>
            </Card>
          )}
          <Button kind="primary" icon="share-social" label={link ? m.parent.sendAgain : m.parent.create} loading={busy} onPress={send} />
          {link && (
            <>
              <Button icon="eye-outline" label={m.parent.preview} onPress={() => Linking.openURL(`${link}?lang=${lang}`).catch(() => {})} />
              <Button kind="ghost" icon="close-circle-outline" label={m.parent.stop} disabled={busy} onPress={stop} />
            </>
          )}
        </>
      )}
      {error !== "" && <Txt color={theme.high}>{error}</Txt>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: spacing.lg, gap: spacing.md },
  head: { alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm },
  center: { textAlign: "center" },
  card: { gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  grow: { flex: 1 },
  gap: { marginTop: spacing.sm },
});
