import { StyleSheet, Text, View } from "react-native";
import { fonts, useTheme } from "@/lib/theme";

/** The readiness score in a ring whose color follows the score: red, then amber, then green. */
export function ReadinessRing({ score, size = 120 }: { score: number; size?: number }) {
  const theme = useTheme();
  const look = score >= 75 ? { c: theme.good, bg: theme.goodSoft } : score >= 40 ? { c: theme.medium, bg: theme.mediumSoft } : { c: theme.high, bg: theme.highSoft };
  return (
    <View
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderColor: look.c, backgroundColor: look.bg }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: score }}
    >
      <Text style={[styles.value, { color: look.c, fontSize: size * 0.28 }]}>{score}%</Text>
    </View>
  );
}

/** The color that goes with a readiness score, for small labels. */
export function useReadinessColor(score: number): string {
  const theme = useTheme();
  return score >= 75 ? theme.good : score >= 40 ? theme.medium : theme.high;
}

const styles = StyleSheet.create({
  ring: { borderWidth: 6, alignItems: "center", justifyContent: "center" },
  value: { fontFamily: fonts.extrabold },
});
