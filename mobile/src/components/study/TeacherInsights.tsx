import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { InsightsResult } from "@shared/semester";
import { useT } from "@/i18n";
import { savedInsights, writeInsights } from "@/lib/semesterApi";
import { radius, spacing, useTheme } from "@/lib/theme";
import { Badge, Button, Card, SectionHeader, Txt } from "../ui";

/** What the teacher of a subject keeps stressing, and questions likely at the exam. Written on request. */
export function TeacherInsights({ subjectKey }: { subjectKey: string }) {
  const m = useT();
  const theme = useTheme();
  const [result, setResult] = useState<InsightsResult | null>(null);
  const [writing, setWriting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    // Reading the saved insights costs nothing; a failure just leaves the button to write them.
    savedInsights(subjectKey)
      .then((r) => active && setResult(r))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [subjectKey]);

  async function write() {
    setWriting(true);
    setError(null);
    try {
      setResult(await writeInsights(subjectKey));
    } catch (err) {
      setError(err instanceof Error ? err.message : m.common.somethingWrong);
    } finally {
      setWriting(false);
    }
  }

  const insights = result?.insights;
  return (
    <>
      <SectionHeader title={m.semester.teacher} />
      <Card style={styles.card}>
        {!insights ? (
          <>
            <Txt variant="small">{m.semester.teacherIntro}</Txt>
            <Button kind="primary" icon="sparkles" label={writing ? m.semester.analysing : m.semester.analyse} loading={writing} onPress={write} />
          </>
        ) : (
          <>
            {insights.teacher_style.map((line) => (
              <View key={line} style={styles.bullet}>
                <Ionicons name="school-outline" size={18} color={theme.primary} />
                <Txt style={styles.grow}>{line}</Txt>
              </View>
            ))}
            {insights.repeated_themes.length > 0 && (
              <View style={styles.themes}>
                <Txt variant="caption">{m.semester.repeated}</Txt>
                {insights.repeated_themes.map((theme_) => (
                  <View key={theme_.topic} style={[styles.theme, { backgroundColor: theme.cardAlt }]}>
                    <Txt variant="bodyStrong">{theme_.topic}</Txt>
                    <Txt variant="small">{theme_.why}</Txt>
                  </View>
                ))}
              </View>
            )}
            {result?.stale && <Button icon="refresh" label={writing ? m.semester.analysing : m.semester.update} loading={writing} onPress={write} />}
          </>
        )}
        {error && <Txt color={theme.high}>{error}</Txt>}
      </Card>

      {insights && insights.predicted_questions.length > 0 && (
        <>
          <SectionHeader title={m.semester.likelyQuestions} />
          {insights.predicted_questions.map((q) => (
            <PredictedQuestion key={q.question} question={q} />
          ))}
        </>
      )}
    </>
  );
}

function PredictedQuestion({ question }: { question: InsightsResult["insights"]["predicted_questions"][number] }) {
  const m = useT();
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const high = question.likelihood === "high";
  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <Txt variant="small" style={styles.grow} numberOfLines={1}>
          {question.topic}
        </Txt>
        <Badge
          label={m.semester.likelihood[question.likelihood]}
          icon={high ? "flame" : undefined}
          color={high ? theme.high : theme.medium}
          background={high ? theme.highSoft : theme.mediumSoft}
        />
      </View>
      <Txt variant="bodyStrong">{question.question}</Txt>
      {open && (
        <View style={[styles.answer, { backgroundColor: theme.goodSoft }]}>
          <Txt>{question.answer}</Txt>
        </View>
      )}
      <Pressable accessibilityRole="button" onPress={() => setOpen(!open)} style={styles.toggle}>
        <Ionicons name={open ? "eye-off-outline" : "eye-outline"} size={18} color={theme.primary} />
        <Txt variant="label" color={theme.primary}>
          {open ? m.semester.hideAnswer : m.semester.showAnswer}
        </Txt>
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  bullet: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
  grow: { flex: 1 },
  themes: { gap: spacing.sm },
  theme: { borderRadius: radius.md, padding: spacing.md, gap: 2 },
  top: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  answer: { borderRadius: radius.md, padding: spacing.md },
  toggle: { flexDirection: "row", alignItems: "center", gap: spacing.xs, alignSelf: "flex-start", paddingVertical: 4 },
});
