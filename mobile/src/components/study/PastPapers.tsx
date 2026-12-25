import { Linking, StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import type { TopicFrequency } from "@shared/semester";
import { useT } from "@/i18n";
import { getApiBaseUrl } from "@/lib/api";
import { photosAvailable } from "@/lib/boardPhotos";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Button, Card, SectionHeader, Txt } from "../ui";

/**
 * The past exam papers of a subject and the topics that keep coming back in them. Papers are added
 * from the phone (photo or PDF), or on the website when the app cannot pick files (browser preview).
 */
export function PastPapers({ subjectKey, count, frequency }: { subjectKey: string; count: number; frequency: TopicFrequency[] }) {
  const m = useT();
  const theme = useTheme();
  const router = useRouter();
  const site = getApiBaseUrl();
  const open = () => site && Linking.openURL(`${site}/papers`).catch(() => {});

  return (
    <>
      <SectionHeader title={m.semester.papers} detail={count ? m.semester.papersCount(count) : undefined} />
      <Card style={styles.card}>
        {count === 0 ? (
          <Txt variant="small">{m.semester.papersNone}</Txt>
        ) : (
          frequency.slice(0, 6).map((f) => (
            <View key={f.topic} style={styles.row}>
              <Ionicons name="repeat" size={18} color={f.papers > 1 ? theme.high : theme.faint} />
              <Txt style={styles.grow}>{f.topic}</Txt>
              <Txt variant="label" color={f.papers > 1 ? theme.high : theme.muted}>
                {m.semester.inPapers(f.papers)}
              </Txt>
            </View>
          ))
        )}
        {photosAvailable ? (
          <Button icon="add-circle-outline" label={m.papersUpload.add} onPress={() => router.push({ pathname: "/papers", params: { subject: subjectKey } })} />
        ) : (
          site && <Button icon="open-outline" label={m.semester.addPapers} onPress={open} />
        )}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.md },
  grow: { flex: 1 },
});
