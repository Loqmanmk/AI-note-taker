import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { addDays, dayToDate, toDay, type Day } from "@shared/study";
import { currentLocale, useT } from "@/i18n";
import { fonts, radius, spacing, useTheme } from "@/lib/theme";
import { Button, IconButton, Txt } from "../ui";

type Props = { initial: Day | null; onCancel: () => void; onSave: (day: Day) => void };

/** A month calendar to pick the exam date, in a bottom sheet. Past days cannot be chosen. */
export function ExamCalendar({ initial, onCancel, onSave }: Props) {
  const m = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const today = toDay();
  const [selected, setSelected] = useState<Day | null>(initial);
  const start = dayToDate(initial ?? today);
  const [month, setMonth] = useState({ year: start.getFullYear(), month: start.getMonth() });

  const first = new Date(month.year, month.month, 1, 12);
  // Weeks start on Monday.
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(month.year, month.month + 1, 0).getDate();
  const firstDay = toDay(first);
  const cells: (Day | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => addDays(firstDay, i)),
  ];
  while (cells.length % 7) cells.push(null);
  // 2024-01-01 was a Monday.
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    dayToDate(addDays("2024-01-01", i)).toLocaleDateString(currentLocale(), { weekday: "narrow" }),
  );
  const shift = (delta: number) => {
    const d = new Date(month.year, month.month + delta, 1);
    setMonth({ year: d.getFullYear(), month: d.getMonth() });
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel={m.common.close} />
      <View style={[styles.sheet, { backgroundColor: theme.card, paddingBottom: insets.bottom + spacing.lg }]}>
        <Txt variant="heading">{m.study.pickDate}</Txt>
        <View style={styles.header}>
          <IconButton icon="chevron-back" label={m.study.previousMonth} onPress={() => shift(-1)} />
          <Txt variant="bodyStrong" style={styles.monthName}>
            {first.toLocaleDateString(currentLocale(), { month: "long", year: "numeric" })}
          </Txt>
          <IconButton icon="chevron-forward" label={m.study.nextMonth} onPress={() => shift(1)} />
        </View>
        <View style={styles.grid}>
          {weekdays.map((w, i) => (
            <View key={`w${i}`} style={styles.weekdayCell}>
              <Text style={[styles.weekday, { color: theme.faint }]}>{w}</Text>
            </View>
          ))}
          {cells.map((day, i) => {
            if (!day) return <View key={`e${i}`} style={styles.cell} />;
            const past = day < today;
            const isSelected = day === selected;
            return (
              <View key={day} style={styles.cell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: past, selected: isSelected }}
                  accessibilityLabel={dayToDate(day).toLocaleDateString(currentLocale(), { dateStyle: "full" })}
                  disabled={past}
                  onPress={() => setSelected(day)}
                  style={[
                    styles.day,
                    isSelected && { backgroundColor: theme.primary },
                    day === today && !isSelected && { borderColor: theme.primary, borderWidth: 1.5 },
                  ]}
                >
                  <Text style={[styles.dayText, { color: isSelected ? theme.primaryInk : past ? theme.faint : theme.ink }]}>
                    {Number(day.slice(8))}
                  </Text>
                </Pressable>
              </View>
            );
          })}
        </View>
        <View style={styles.actions}>
          <Button label={m.common.cancel} onPress={onCancel} style={styles.grow} />
          <Button
            kind="primary"
            icon="checkmark"
            label={m.study.save}
            disabled={!selected}
            onPress={() => selected && onSave(selected)}
            style={styles.grow}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(10, 8, 20, 0.45)" },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, gap: spacing.md },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  monthName: { textTransform: "capitalize" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  weekdayCell: { width: `${100 / 7}%`, alignItems: "center", paddingVertical: 4 },
  weekday: { fontFamily: fonts.bold, fontSize: 12 },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, padding: 3 },
  day: { flex: 1, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  dayText: { fontFamily: fonts.semibold, fontSize: 15 },
  actions: { flexDirection: "row", gap: spacing.sm },
  grow: { flex: 1 },
});
