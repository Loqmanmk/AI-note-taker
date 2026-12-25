import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { buildExamPlan, dayToDate, daysBetween, subjectReadiness, type Day, type PlanDay } from "@shared/study";
import { ExamCalendar } from "@/components/study/ExamCalendar";
import { PastPapers } from "@/components/study/PastPapers";
import { TeacherInsights } from "@/components/study/TeacherInsights";
import { ReadinessRing } from "@/components/study/ReadinessRing";
import { Badge, Button, Card, ProgressBar, SectionHeader, Txt, forwardChevron } from "@/components/ui";
import { useSubjectPapers } from "@/hooks/usePapers";
import { useStudy } from "@/hooks/useStudy";
import { currentLocale, useT } from "@/i18n";
import { relativeDay } from "@/i18n/format";
import { showMessage } from "@/lib/confirm";
import { studyStore } from "@/lib/studyStore";
import { radius, spacing, useTheme } from "@/lib/theme";

/** One subject: how ready the student is, what to fix today, the exam date and the revision plan. */
export default function SubjectScreen() {
  const m = useT();
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { key } = useLocalSearchParams<{ key: string }>();
  const study = useStudy();
  const [picking, setPicking] = useState(false);

  const subject = study.subjects.find((s) => s.key === key);
  const papers = useSubjectPapers(key);
  const readiness = useMemo(
    () => (subject ? subjectReadiness(subject.classes, study.states, study.today, papers.papersFor) : null),
    [subject, study.states, study.today, papers.papersFor],
  );
  const exam = study.exams.find((e) => e.subjectKey === key);
  const daysLeft = exam ? daysBetween(study.today, exam.examDate) : null;
  const plan = useMemo(
    () => (readiness && exam && daysLeft !== null && daysLeft >= 0 ? buildExamPlan(readiness.topics, study.today, exam.examDate) : []),
    [readiness, exam, daysLeft, study.today],
  );

  if (!subject || !readiness) {
    return (
      <View style={styles.missing}>
        <Stack.Screen options={{ title: "" }} />
        <Txt tone="muted">{m.classScreen.missing}</Txt>
      </View>
    );
  }

  const practise = (topics: string[]) =>
    router.push({ pathname: "/review", params: { subject: subject.key, topics: topics.join("|") } });

  async function removeExam() {
    try {
      await studyStore.removeExam(subject!.key);
    } catch {
      showMessage(m.study.exam, m.study.couldNotRemove);
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.screen, { paddingBottom: insets.bottom + spacing.xxl }]}>
      <Stack.Screen options={{ title: subject.name }} />

      <Card style={styles.hero}>
        <ReadinessRing score={readiness.score} />
        <Txt variant="heading">{m.study.readiness}</Txt>
        <Txt variant="small" style={styles.center}>
          {m.study.subjectScoreHint}
        </Txt>
      </Card>

      <SectionHeader title={m.study.weakSpots} />
      {readiness.weakSpots.length === 0 ? (
        <Txt tone="muted">{m.study.noWeakSpots}</Txt>
      ) : (
        readiness.weakSpots.map((spot) => (
          <Card key={`${spot.classId}:${spot.topic}`} style={styles.spot}>
            <View style={styles.spotTop}>
              <View style={styles.grow}>
                <Txt variant="bodyStrong">{spot.topic}</Txt>
                <Txt variant="small" numberOfLines={1}>
                  {m.study.topicFrom(spot.classTitle)}
                </Txt>
                {spot.papers > 0 && (
                  <Txt variant="label" color={theme.high}>
                    {m.semester.inPapers(spot.papers)}
                  </Txt>
                )}
              </View>
              <Badge
                label={m.focus.priority[spot.priority]}
                color={spot.priority === "high" ? theme.high : spot.priority === "medium" ? theme.medium : theme.low}
                background={spot.priority === "high" ? theme.highSoft : spot.priority === "medium" ? theme.mediumSoft : theme.lowSoft}
              />
            </View>
            <ProgressBar value={spot.mastery} color={theme.medium} />
            <Button icon="flash-outline" label={m.study.review} onPress={() => practise([spot.topic])} />
          </Card>
        ))
      )}

      <Button
        icon="chatbubbles-outline"
        label={m.semester.askSubject(subject.name)}
        onPress={() => router.push({ pathname: "/ask", params: { subject: subject.key } })}
      />

      <SectionHeader title={m.study.exam} />
      <Card style={styles.exam}>
        {exam && daysLeft !== null ? (
          <>
            <View style={styles.examTop}>
              <Ionicons name="calendar" size={22} color={theme.primary} />
              <View style={styles.grow}>
                <Txt variant="bodyStrong">
                  {dayToDate(exam.examDate).toLocaleDateString(currentLocale(), { weekday: "long", day: "numeric", month: "long" })}
                </Txt>
                <Txt variant="small">
                  {daysLeft < 0 ? m.study.examPassed : daysLeft === 0 ? m.study.examTodayLong : m.study.examCountdown(daysLeft)}
                </Txt>
              </View>
            </View>
            <View style={styles.row}>
              <Button icon="create-outline" label={m.study.changeExam} onPress={() => setPicking(true)} style={styles.grow} />
              <Button kind="ghost" icon="trash-outline" label={m.study.removeExam} onPress={removeExam} />
            </View>
          </>
        ) : (
          <Button kind="primary" icon="calendar-outline" label={m.study.addExam} onPress={() => setPicking(true)} />
        )}
      </Card>

      {plan.length > 0 && (
        <>
          <SectionHeader title={m.study.plan} />
          {plan.map((day) => (
            <PlanRow key={day.day} day={day} today={study.today} states={study.states} onPractise={practise} />
          ))}
        </>
      )}

      <TeacherInsights subjectKey={subject.key} />

      <PastPapers subjectKey={subject.key} count={papers.papers.length} frequency={papers.frequency} />

      <SectionHeader title={m.study.classes(subject.classes.length)} />
      {subject.classes.map((c) => (
        <Pressable
          key={c.id}
          accessibilityRole="button"
          onPress={() => router.push({ pathname: "/class/[id]", params: { id: c.id } })}
          style={({ pressed }) => [styles.classRow, { backgroundColor: theme.card, borderColor: theme.line, opacity: pressed ? 0.75 : 1 }]}
        >
          <View style={styles.grow}>
            <Txt variant="bodyStrong" numberOfLines={1}>
              {c.pack.title}
            </Txt>
            <Txt variant="small">{relativeDay(c.date, m)}</Txt>
          </View>
          <Ionicons name={forwardChevron()} size={20} color={theme.faint} />
        </Pressable>
      ))}

      {picking && (
        <ExamCalendar
          initial={exam?.examDate ?? null}
          onCancel={() => setPicking(false)}
          onSave={(day: Day) => {
            setPicking(false);
            studyStore.setExam(subject.key, subject.name, day);
          }}
        />
      )}
    </ScrollView>
  );
}

function PlanRow({
  day,
  today,
  states,
  onPractise,
}: {
  day: PlanDay;
  today: Day;
  states: ReturnType<typeof useStudy>["states"];
  onPractise: (topics: string[]) => void;
}) {
  const m = useT();
  const theme = useTheme();
  const isToday = day.day === today;
  const isPast = day.day < today;
  // A day is done when every card of its topics was reviewed on that day.
  const done =
    day.topics.length > 0 &&
    day.topics.every((t) => t.cards.length > 0 && t.cards.every((c) => (states.get(c.key)?.lastReviewed ?? "") >= day.day));
  const label = dayToDate(day.day).toLocaleDateString(currentLocale(), { weekday: "short", day: "numeric", month: "short" });

  return (
    <View
      style={[
        styles.planRow,
        { backgroundColor: theme.card, borderColor: isToday ? theme.primary : theme.line, opacity: isPast && !isToday ? 0.55 : 1 },
        isToday && styles.planToday,
      ]}
    >
      <View style={styles.planTop}>
        <Txt variant="label" style={styles.grow}>
          {label}
        </Txt>
        {isToday && <Badge label={m.study.planToday} color={theme.primary} background={theme.primarySoft} />}
        {done && <Badge label={m.study.planDone} icon="checkmark-circle" color={theme.good} background={theme.goodSoft} />}
      </View>
      {day.kind === "exam" ? (
        <Txt variant="bodyStrong" color={theme.high}>
          {m.study.planExamDay}
        </Txt>
      ) : (
        <>
          {day.kind === "review" && <Txt variant="small">{m.study.planReviewDay}</Txt>}
          {day.topics.map((t) => (
            <Txt key={`${t.classId}:${t.topic}`} numberOfLines={2}>
              • {t.topic}
            </Txt>
          ))}
          {isToday && !done && (
            <Button kind="primary" icon="flash-outline" label={m.study.review} onPress={() => onPractise(day.topics.map((t) => t.topic))} />
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { padding: spacing.lg, gap: spacing.md },
  missing: { flex: 1, alignItems: "center", justifyContent: "center" },
  hero: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xl },
  center: { textAlign: "center" },
  spot: { gap: spacing.sm },
  spotTop: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm },
  grow: { flex: 1 },
  exam: { gap: spacing.md },
  examTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  row: { flexDirection: "row", gap: spacing.sm, alignItems: "center" },
  planRow: { borderWidth: 1, borderRadius: radius.lg, padding: spacing.md, gap: 6 },
  planToday: { borderWidth: 2 },
  planTop: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  classRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, borderWidth: 1, borderRadius: radius.lg, padding: spacing.md },
});
