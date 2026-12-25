import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useT } from "@/i18n";
import { showMessage } from "@/lib/confirm";
import { spacing } from "@/lib/theme";
import { Button } from "../ui";

/** Takes a photo of the board while recording. The recording goes on while the camera is open. */
export function PhotoButton({ count, onTake }: { count: number; onTake: () => Promise<void> }) {
  const m = useT();
  const [busy, setBusy] = useState(false);

  async function take() {
    setBusy(true);
    try {
      await onTake();
    } catch (err) {
      showMessage(m.photos.title, err instanceof Error ? err.message : m.common.somethingWrong);
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.wrap}>
      <Button
        icon="camera-outline"
        label={count ? m.photos.takeAnother(count) : m.photos.take}
        accessibilityHint={m.photos.takeHint}
        loading={busy}
        onPress={take}
      />
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { marginTop: spacing.md } });
