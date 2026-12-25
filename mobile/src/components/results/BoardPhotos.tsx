import { useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { BoardPhoto } from "@shared/photos";
import { formatClock } from "@shared/transcript";
import { useT } from "@/i18n";
import { fonts, radius, spacing, useTheme } from "@/lib/theme";
import { IconButton, SectionHeader } from "../ui";

/** The photos of the board taken during the class, at the minute they were taken. Tap one to see it full screen. */
export function BoardPhotos({ photos }: { photos: BoardPhoto[] }) {
  const m = useT();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<BoardPhoto | null>(null);
  if (!photos.length) return null;

  return (
    <View style={styles.wrap}>
      <SectionHeader title={m.photos.title} detail={m.photos.count(photos.length)} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {photos.map((photo) => (
          <Pressable
            key={photo.id}
            accessibilityRole="imagebutton"
            accessibilityLabel={m.photos.at(formatClock(photo.atSeconds))}
            onPress={() => setOpen(photo)}
            style={({ pressed }) => [styles.thumb, { borderColor: theme.line, opacity: pressed ? 0.8 : 1 }]}
          >
            <Image source={{ uri: photo.url }} style={styles.image} resizeMode="cover" />
            <View style={styles.time}>
              <Text style={styles.timeText}>{formatClock(photo.atSeconds)}</Text>
            </View>
          </Pressable>
        ))}
      </ScrollView>

      <Modal visible={open !== null} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={[styles.viewer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.viewerBar}>
            <Text style={styles.viewerTime}>{open ? m.photos.at(formatClock(open.atSeconds)) : ""}</Text>
            <IconButton icon="close" label={m.common.close} color="#FFFFFF" onPress={() => setOpen(null)} />
          </View>
          {open && <Image source={{ uri: open.url }} style={styles.full} resizeMode="contain" accessibilityIgnoresInvertColors />}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.lg },
  strip: { gap: spacing.sm, paddingVertical: 2 },
  thumb: { width: 132, height: 96, borderRadius: radius.md, borderWidth: 1, overflow: "hidden" },
  image: { width: "100%", height: "100%" },
  time: { position: "absolute", left: 6, bottom: 6, backgroundColor: "rgba(10,8,20,0.7)", borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  timeText: { color: "#FFFFFF", fontFamily: fonts.bold, fontSize: 12, fontVariant: ["tabular-nums"] },
  viewer: { flex: 1, backgroundColor: "#000000" },
  viewerBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.lg },
  viewerTime: { color: "#FFFFFF", fontFamily: fonts.bold, fontSize: 15 },
  full: { flex: 1 },
});
