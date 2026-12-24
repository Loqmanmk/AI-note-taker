import { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { allCards, daysBetween, pickDailySession, subjectReadiness } from "@shared/study";
import { useAllPapers } from "@/hooks/usePapers";
import { useStudy } from "@/hooks/useStudy";
import { useT } from "@/i18n";
import { fonts, radius, spacing, useTheme } from "@/lib/theme";
import { Button, Card, Txt } from "../ui";
import { useReadinessColor } from "./ReadinessRing";

/** On the home screen: the streak, today's review, readiness per subject and the next exam. */
export function TodayCard() {
  const m = useT();
  const theme = useTheme();
  const router = useRouter();
  const study = useStudy();
  const papersFor = useAllPapers();

  const dueToday = useMemo(
    () => pickDailySession(allCards(study.classes), study.states, study.today).length,
    [study.classes, study.states, study.today],
  );
  const scores = useMemo(
    () =>
      study.subjects.map((s) => ({ subject: s, score: subjectReadiness(s.classes, study.states, study.today, papersFor(s.key)).score })),
    [study.subjects, study.states, study.today, papersFor],
  );
  const nextExam = useMemo(
    () =>
      study.exams
        .map((e) => ({ ...e, days: daysBetween(study.today, e.examDate) }))
        .filter((e) => e.days >= 0)
        .sort((a, b) => a.days - b.days)[0],
    [study.exams, study.today],
  );

  if (study.subjects.length === 0) return null;
  const { current, doneToday } = study.streak;

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <Txt variant="heading" style={styles.grow}>
          {m.study.today}
        </Txt>
        <View
          style={[styles.streak, { backgroundColor: current > 0 ? theme.lostSoft : theme.cardAlt }]}
          accessibilityLabel={m.study.streak(current)}
        >
          <Ionicons name="flame" size={16} color={current > 0 ? theme.lost : theme.faint} />
          <Text style={[styles.streakText, { color: current > 0 ? theme.lostInk : theme.muted }]}>{m.study.streakShort(current)}</Text>
        </View>
      </View>

      {doneToday ? (
        <View style={styles.done}>
          <Ionicons name="checkmark-circle" size={22} color={theme.good} />
          <Txt variant="bodyStrong" color={theme.good} style={styles.grow}>
            {m.study.doneToday}
          </Txt>
        </View>
      ) : dueToday > 0 ? (
        <Txt variant="small">{m.study.reviewSummary(dueToday)}</Txt>
      ) : (
        <Txt variant="small">{m.study.upToDate}</Txt>
      )}
      {dueToday > 0 && (
        <Button
          kind={doneToday ? "secondary" : "primary"}
          icon={doneToday ? "refresh" : "flash"}
          label={doneToday ? m.study.practiceMore : m.study.startReview}
          onPress={() => router.push("/review")}
        />
      )}

      <Txt variant="caption" style={styles.label}>
        {m.study.readiness}
      </Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {scores.map(({ subject, score }) => (
          <SubjectChip key={subject.key} name={subject.name} score={score} onPress={() => router.push({ pathname: "/subject/[key]", params: { key: subject.key } })} />
        ))}
      </ScrollView>

      <Button kind="ghost" icon="chatbubbles-outline" label={m.semester.askHome} onPress={() => router.push("/ask")} />

      {nextExam && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/subject/[key]", params: { key: nextExam.subjectKey } })}
          style={[styles.exam, { backgroundColor: theme.primarySoft }]}
        >
          <Ionicons name="calendar" size={18} color={theme.primary} />
          <Txt variant="label" color={theme.primary} style={styles.grow}>
            {m.study.examIn(nextExam.subjectName, nextExam.days)}
          </Txt>
        </Pressable>
      )}
    </Card>
  );
}

function SubjectChip({ name, score, onPress }: { name: string; score: number; onPress: () => void }) {
  const m = useT();
  const theme = useTheme();
  const color = useReadinessColor(score);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={m.study.readinessOf(name, score)}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, { borderColor: theme.line, backgroundColor: theme.card, opacity: pressed ? 0.7 : 1 }]}
    >
      <Text style={[styles.chipName, { color: theme.ink }]} numberOfLines={1}>
        {name}
      </Text>
      <Text style={[styles.chipScore, { color }]}>{score}%</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, marginBottom: spacing.lg },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  grow: { flex: 1 },
  streak: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  streakText: { fontFamily: fonts.bold, fontSize: 13 },
  done: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  label: { marginTop: spacing.xs },
  chips: { gap: spacing.sm, paddingVertical: 2 },
  chip: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, minWidth: 96, maxWidth: 180 },
  chipName: { fontFamily: fonts.semibold, fontSize: 13 },
  chipScore: { fontFamily: fonts.extrabold, fontSize: 20 },
  exam: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.md, padding: spacing.md },
});
