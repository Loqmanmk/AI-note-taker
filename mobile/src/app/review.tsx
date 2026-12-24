import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  allCards,
  currentStreak,
  pickDailySession,
  pickPractice,
  sameTopic,
  subjectKey as toSubjectKey,
  subjectReadiness,
  toDay,
  type Card,
  type ReviewState,
} from "@shared/study";
import type { SavedClass } from "@shared/schema";
import { Button, Card as Surface, IconBubble, ProgressBar, Txt } from "@/components/ui";
import { useSubjectPapers } from "@/hooks/usePapers";
import { useStudy } from "@/hooks/useStudy";
import { useT } from "@/i18n";
import { studyStore } from "@/lib/studyStore";
import { isReminderOn, turnReminderOff, turnReminderOn } from "@/lib/studyReminder";
import { fonts, radius, spacing, useTheme } from "@/lib/theme";

/**
 * A review session. Without parameters: the daily review. With subject (and optional topics,
 * separated by "|"): practice on those topics, or on the subject's weak spots.
 */
export default function ReviewScreen() {
  const m = useT();
  const { subject, topics } = useLocalSearchParams<{ subject?: string; topics?: string }>();
  const study = useStudy();
  const loaded = study.status === "ready";
  const title = subject ? m.study.practiceTitle : m.study.dailyTitle;

  return (
    <>
      <Stack.Screen options={{ title }} />
      {loaded ? (
        <Session
          classes={study.classes}
          states={study.states}
          subjectKey={subject}
          topics={topics ? topics.split("|") : []}
        />
      ) : (
        <View style={styles.center}>
          <ActivityIndicator />
        </View>
      )}
    </>
  );
}

function chooseCards(
  classes: SavedClass[],
  states: ReadonlyMap<string, ReviewState>,
  subjectKey?: string,
  topics: string[] = [],
  papersFor?: (topic: string) => number,
): Card[] {
  const today = toDay();
  if (!subjectKey) return pickDailySession(allCards(classes), states, today);
  const subjectClasses = classes.filter((c) => !c.demo && toSubjectKey(c.pack.subject) === subjectKey);
  const readiness = subjectReadiness(subjectClasses, states, today, papersFor);
  const chosen = topics.length
    ? readiness.topics.filter((t) => topics.some((name) => sameTopic(name, t.topic)))
    : readiness.weakSpots;
  const cards = [...new Map(chosen.flatMap((t) => t.cards).map((c) => [c.key, c])).values()];
  return pickPractice(cards, states, 10);
}

type SessionProps = {
  classes: SavedClass[];
  states: ReadonlyMap<string, ReviewState>;
  subjectKey?: string;
  topics: string[];
};

function Session({ classes, states, subjectKey, topics }: SessionProps) {
  const m = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // The cards are chosen once, when the session starts, so answering does not reshuffle them.
  const papers = useSubjectPapers(subjectKey);
  const [cards] = useState(() => chooseCards(classes, states, subjectKey, topics, papers.papersFor));
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const titles = useMemo(() => new Map(classes.map((c) => [c.id, c.pack.title])), [classes]);

  if (cards.length === 0) {
    return (
      <View style={[styles.center, { padding: spacing.xl }]}>
        <IconBubble name="sparkles" color={theme.primary} background={theme.primarySoft} size={64} />
        <Txt style={styles.centerText}>{classes.length ? m.study.upToDate : m.study.nothingYet}</Txt>
      </View>
    );
  }

  if (finished) return <SessionEnd correct={correct} total={cards.length} />;

  const card = cards[index];
  function onAnswered(right: boolean) {
    studyStore.answer(card, right);
    if (right) setCorrect((n) => n + 1);
  }
  /** Goes on to the next card; justRight counts an answer given in the same tap, not yet in state. */
  function next(justRight = false) {
    if (index + 1 < cards.length) setIndex(index + 1);
    else {
      studyStore.finishSession(cards.length, correct + (justRight ? 1 : 0));
      setFinished(true);
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingBottom: insets.bottom + spacing.xxl }]}>
      <Txt variant="label" tone="muted">
        {m.quiz.progress(index + 1, cards.length)}
      </Txt>
      <ProgressBar value={index / cards.length} />
      <Txt variant="small" numberOfLines={1}>
        {m.study.fromClass(titles.get(card.classId) ?? "")}
      </Txt>
      {card.kind === "quiz" ? (
        <QuizCard key={card.key} card={card} onAnswered={onAnswered} onNext={() => next()} isLast={index + 1 === cards.length} />
      ) : (
        <TermCard
          key={card.key}
          card={card}
          onAnswered={(right) => {
            onAnswered(right);
            next(right);
          }}
        />
      )}
    </ScrollView>
  );
}

function QuizCard({ card, onAnswered, onNext, isLast }: { card: Extract<Card, { kind: "quiz" }>; onAnswered: (right: boolean) => void; onNext: () => void; isLast: boolean }) {
  const m = useT();
  const theme = useTheme();
  const [picked, setPicked] = useState<number | null>(null);
  const q = card.quiz;
  const answered = picked !== null;
  const right = picked === q.correct_index;

  function answer(option: number) {
    if (answered) return;
    const ok = option === q.correct_index;
    Haptics.notificationAsync(ok ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
    setPicked(option);
    onAnswered(ok);
  }

  return (
    <>
      <Surface style={styles.questionCard}>
        <Txt variant="title" style={styles.question}>
          {q.question}
        </Txt>
        {q.options.map((option, j) => {
          const isRight = answered && j === q.correct_index;
          const isWrong = answered && j === picked && !right;
          const look = isRight
            ? { border: theme.good, bg: theme.goodSoft, icon: "checkmark-circle" as const, color: theme.good }
            : isWrong
              ? { border: theme.high, bg: theme.highSoft, icon: "close-circle" as const, color: theme.high }
              : { border: theme.line, bg: theme.card, icon: null, color: theme.faint };
          return (
            <Pressable
              key={j}
              accessibilityRole="button"
              accessibilityState={{ disabled: answered, selected: j === picked }}
              accessibilityLabel={`${String.fromCharCode(65 + j)}. ${option}${isRight ? `, ${m.quiz.correctAnswer}` : isWrong ? `, ${m.quiz.wrongAnswer}` : ""}`}
              disabled={answered}
              onPress={() => answer(j)}
              style={({ pressed }) => [
                styles.option,
                { borderColor: look.border, backgroundColor: look.bg, opacity: answered && !isRight && !isWrong ? 0.6 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
              ]}
            >
              <View style={[styles.letter, { backgroundColor: theme.cardAlt }]}>
                <Text style={[styles.letterText, { color: theme.muted }]}>{String.fromCharCode(65 + j)}</Text>
              </View>
              <Txt style={styles.grow}>{option}</Txt>
              {look.icon && <Ionicons name={look.icon} size={22} color={look.color} />}
            </Pressable>
          );
        })}
        {answered && (
          <View style={[styles.feedback, { backgroundColor: right ? theme.goodSoft : theme.highSoft }]} accessibilityLiveRegion="polite">
            <Txt variant="bodyStrong" color={right ? theme.good : theme.high}>
              {right ? m.quiz.correct : m.quiz.notQuite}
            </Txt>
            <Txt>{q.explanation}</Txt>
          </View>
        )}
      </Surface>
      {answered && <Button kind="primary" label={isLast ? m.study.finish : m.study.next} onPress={onNext} />}
    </>
  );
}

function TermCard({ card, onAnswered }: { card: Extract<Card, { kind: "term" }>; onAnswered: (right: boolean) => void }) {
  const m = useT();
  const theme = useTheme();
  const [revealed, setRevealed] = useState(false);
  return (
    <>
      <Surface style={[styles.questionCard, styles.termCard]}>
        <Txt variant="small">{m.study.termPrompt}</Txt>
        <Txt variant="display" style={styles.centerText}>
          {card.term}
        </Txt>
        {revealed && (
          <View style={[styles.feedback, { backgroundColor: theme.primarySoft, alignSelf: "stretch" }]} accessibilityLiveRegion="polite">
            <Txt>{card.definition}</Txt>
          </View>
        )}
      </Surface>
      {revealed ? (
        <View style={styles.row}>
          <Button icon="close" label={m.study.didNotKnow} onPress={() => onAnswered(false)} style={styles.grow} />
          <Button kind="primary" icon="checkmark" label={m.study.knewIt} onPress={() => onAnswered(true)} style={styles.grow} />
        </View>
      ) : (
        <Button kind="primary" icon="eye-outline" label={m.study.showAnswer} onPress={() => setRevealed(true)} />
      )}
    </>
  );
}

function SessionEnd({ correct, total }: { correct: number; total: number }) {
  const m = useT();
  const theme = useTheme();
  const router = useRouter();
  const study = useStudy();
  const streak = currentStreak(study.days, toDay()).current;
  const [reminder, setReminder] = useState<boolean | null>(null);

  useEffect(() => {
    // Reminders are local notifications: there are none in a browser.
    if (Platform.OS === "web") return;
    let active = true;
    isReminderOn().then((on) => active && setReminder(on));
    return () => {
      active = false;
    };
  }, []);

  async function toggleReminder() {
    if (reminder) {
      await turnReminderOff();
      setReminder(false);
    } else {
      setReminder(await turnReminderOn());
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Surface style={styles.end}>
        <View style={[styles.flame, { backgroundColor: theme.lostSoft }]}>
          <Ionicons name="flame" size={44} color={theme.lost} />
        </View>
        <Txt variant="title" style={styles.centerText}>
          {m.study.doneTitle}
        </Txt>
        <Txt variant="bodyStrong" color={theme.lostInk} style={styles.centerText}>
          {m.study.streak(streak)}
        </Txt>
        <Txt tone="muted" style={styles.centerText}>
          {m.study.doneScore(correct, total)}
        </Txt>
        <Txt variant="small" style={styles.centerText}>
          {m.study.keepGoing}
        </Txt>
      </Surface>
      {reminder !== null && (
        <Button
          kind={reminder ? "ghost" : "secondary"}
          icon={reminder ? "notifications" : "notifications-outline"}
          label={reminder ? `${m.study.reminderOn} · ${m.study.reminderStop}` : m.study.reminderOff}
          onPress={toggleReminder}
        />
      )}
      <Button kind="primary" icon="home-outline" label={m.study.backHome} onPress={() => router.dismissTo("/")} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: spacing.lg, gap: spacing.md },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.lg },
  centerText: { textAlign: "center" },
  questionCard: { marginTop: spacing.sm },
  termCard: { alignItems: "center", gap: spacing.md, paddingVertical: spacing.xl },
  question: { marginBottom: spacing.lg },
  option: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  letter: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  letterText: { fontFamily: fonts.bold, fontSize: 14 },
  grow: { flex: 1 },
  row: { flexDirection: "row", gap: spacing.sm },
  feedback: { borderRadius: radius.md, padding: spacing.md, marginTop: spacing.sm, gap: 4 },
  end: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  flame: { width: 88, height: 88, borderRadius: 44, alignItems: "center", justifyContent: "center", marginBottom: spacing.sm },
});
