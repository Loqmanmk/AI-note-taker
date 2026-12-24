import { useMemo, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AskResponse } from "@shared/semester";
import { subjectReadiness } from "@shared/study";
import { Button, Card, IconBubble, Txt } from "@/components/ui";
import { useStudy } from "@/hooks/useStudy";
import { currentLocale, useT } from "@/i18n";
import { askSemester } from "@/lib/semesterApi";
import { fonts, radius, spacing, useTheme } from "@/lib/theme";

type Turn = { id: number; question: string; answer?: AskResponse; error?: string };

/** Ask a question; the answer comes only from the student's own classes, citing them. */
export default function AskScreen() {
  const m = useT();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { subject: subjectKey } = useLocalSearchParams<{ subject?: string }>();
  const study = useStudy();
  const subject = study.subjects.find((s) => s.key === subjectKey);
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const nextId = useRef(1);

  // Suggestions from what the student should work on: their weak spots first.
  const suggestions = useMemo(() => {
    const pool = subject ? [subject] : study.subjects.slice(0, 3);
    const topics = pool.flatMap((s) => subjectReadiness(s.classes, study.states, study.today).weakSpots.map((w) => w.topic));
    const [first, second] = [...new Set(topics)];
    return [first && m.semester.explainTopic(first), second && m.semester.examQuestionOn(second)].filter(Boolean) as string[];
  }, [subject, study.subjects, study.states, study.today, m]);

  async function ask(text = question) {
    const q = text.trim();
    if (q.length < 3 || busy) return;
    const id = nextId.current++;
    setTurns((t) => [...t, { id, question: q }]);
    setQuestion("");
    setBusy(true);
    try {
      const answer = await askSemester(q, subjectKey);
      setTurns((t) => t.map((turn) => (turn.id === id ? { ...turn, answer } : turn)));
    } catch (err) {
      const error = err instanceof Error ? err.message : m.common.somethingWrong;
      setTurns((t) => t.map((turn) => (turn.id === id ? { ...turn, error } : turn)));
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  }

  const hasClasses = study.classes.some((c) => !c.demo);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Stack.Screen options={{ title: subject ? subject.name : m.semester.askTitle }} />
      <ScrollView ref={scroll} contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        {turns.length === 0 && (
          <View style={styles.empty}>
            <IconBubble name="chatbubbles-outline" color={theme.primary} background={theme.primarySoft} size={56} />
            <Txt variant="heading" style={styles.center}>
              {subject ? m.semester.askSubject(subject.name) : m.semester.askTitle}
            </Txt>
            <Txt variant="small" style={styles.center}>
              {hasClasses ? m.semester.intro : m.semester.noClasses}
            </Txt>
            {hasClasses && suggestions.length > 0 && (
              <View style={styles.suggestions}>
                <Txt variant="caption">{m.semester.suggestions}</Txt>
                {suggestions.map((s) => (
                  <Pressable
                    key={s}
                    accessibilityRole="button"
                    onPress={() => ask(s)}
                    style={({ pressed }) => [styles.suggestion, { borderColor: theme.line, backgroundColor: theme.card, opacity: pressed ? 0.7 : 1 }]}
                  >
                    <Ionicons name="sparkles-outline" size={16} color={theme.primary} />
                    <Txt style={styles.flex}>{s}</Txt>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}

        {turns.map((turn) => (
          <View key={turn.id} style={styles.turn}>
            <View style={[styles.question, { backgroundColor: theme.primary }]}>
              <Txt color={theme.primaryInk}>{turn.question}</Txt>
            </View>
            {turn.answer ? (
              <Card style={styles.answer}>
                {turn.answer.found && turn.answer.answer ? (
                  <Txt>{turn.answer.answer}</Txt>
                ) : (
                  <Txt tone="muted">{turn.answer.answer || m.semester.notFound}</Txt>
                )}
                {turn.answer.classes.length > 0 && (
                  <View style={styles.sources}>
                    <Txt variant="caption">{m.semester.sources}</Txt>
                    {turn.answer.classes.map((c) => (
                      <Pressable
                        key={c.id}
                        accessibilityRole="button"
                        onPress={() => router.push({ pathname: "/class/[id]", params: { id: c.id } })}
                        style={({ pressed }) => [styles.source, { backgroundColor: theme.cardAlt, opacity: pressed ? 0.7 : 1 }]}
                      >
                        <Ionicons name="document-text-outline" size={16} color={theme.primary} />
                        <Txt variant="label" numberOfLines={1} style={styles.flex}>
                          {c.title}
                        </Txt>
                        <Txt variant="small">{new Date(c.date).toLocaleDateString(currentLocale(), { day: "numeric", month: "short" })}</Txt>
                      </Pressable>
                    ))}
                  </View>
                )}
              </Card>
            ) : turn.error ? (
              <Card style={[styles.answer, { backgroundColor: theme.highSoft }]}>
                <Txt color={theme.high}>{turn.error}</Txt>
              </Card>
            ) : (
              <Card style={[styles.answer, styles.thinking]}>
                <Ionicons name="hourglass-outline" size={18} color={theme.faint} />
                <Txt tone="muted">{m.semester.thinking}</Txt>
              </Card>
            )}
          </View>
        ))}
      </ScrollView>

      <View style={[styles.composer, { backgroundColor: theme.card, borderColor: theme.line, paddingBottom: insets.bottom + spacing.sm }]}>
        <TextInput
          value={question}
          onChangeText={setQuestion}
          placeholder={m.semester.placeholder}
          placeholderTextColor={theme.faint}
          multiline
          maxLength={500}
          editable={hasClasses}
          accessibilityLabel={m.semester.placeholder}
          style={[styles.input, { color: theme.ink, backgroundColor: theme.cardAlt, textAlign: Platform.OS === "web" ? undefined : "auto" }]}
          onSubmitEditing={() => ask()}
        />
        <Button kind="primary" icon="send" label={m.semester.send} onPress={() => ask()} disabled={!hasClasses || question.trim().length < 3} loading={busy} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { padding: spacing.lg, gap: spacing.lg, flexGrow: 1 },
  center: { textAlign: "center" },
  empty: { alignItems: "center", gap: spacing.md, paddingTop: spacing.xl },
  suggestions: { alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.md },
  suggestion: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderRadius: radius.md, padding: spacing.md },
  turn: { gap: spacing.sm },
  question: { alignSelf: "flex-end", maxWidth: "85%", borderRadius: radius.lg, borderBottomRightRadius: 6, padding: spacing.md },
  answer: { gap: spacing.md },
  thinking: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  sources: { gap: spacing.xs },
  source: { flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, padding: spacing.md, borderTopWidth: 1 },
  input: { flex: 1, minHeight: 48, maxHeight: 120, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontFamily: fonts.medium, fontSize: 15 },
});
