import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { File as LocalFile } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { Stack, useLocalSearchParams } from "expo-router";
import { PAPER_MAX_BYTES, PaperResponseSchema, type ExamPaper } from "@shared/semester";
import { Button, Card, IconBubble, Txt } from "@/components/ui";
import { useStudy } from "@/hooks/useStudy";
import { useT } from "@/i18n";
import { postAndParse } from "@/lib/api";
import { papersStore } from "@/lib/papersStore";
import { spacing, useTheme } from "@/lib/theme";

type Picked = { uri: string; name: string; type: string; size?: number };

/** Adds a past exam paper of a subject from the phone: a photo of it, or a PDF. */
export default function AddPaperScreen() {
  const m = useT();
  const theme = useTheme();
  const { subject: subjectKey } = useLocalSearchParams<{ subject: string }>();
  const subject = useStudy().subjects.find((s) => s.key === subjectKey);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [added, setAdded] = useState<ExamPaper | null>(null);

  async function photo(source: "camera" | "library") {
    const permission =
      source === "camera" ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return setError(m.photos.cameraDenied);
    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.6, exif: false };
    const result = source === "camera" ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset) await send({ uri: asset.uri, name: asset.fileName ?? "paper.jpg", type: asset.mimeType ?? "image/jpeg", size: asset.fileSize });
  }

  async function pdf() {
    const result = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: true });
    const asset = result.canceled ? undefined : result.assets[0];
    if (asset) await send({ uri: asset.uri, name: asset.name, type: asset.mimeType ?? "application/pdf", size: asset.size });
  }

  async function send(file: Picked) {
    if (!subject) return;
    setError("");
    setAdded(null);
    const local = new LocalFile(file.uri);
    if ((file.size ?? local.size) > PAPER_MAX_BYTES) return setError(m.papersUpload.tooBig);
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", local);
      form.append("subject", subject.name);
      form.append("title", file.name.replace(/\.\w+$/, "").slice(0, 200));
      const { paper } = await postAndParse("/api/semester/papers", { body: form }, PaperResponseSchema);
      setAdded(paper);
      void papersStore.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : m.common.somethingWrong);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Stack.Screen options={{ title: subject?.name ?? m.semester.papers }} />
      <View style={styles.head}>
        <IconBubble name="documents-outline" color={theme.primary} background={theme.primarySoft} size={56} />
        <Txt variant="heading">{m.papersUpload.title}</Txt>
        <Txt variant="small" style={styles.center}>
          {m.papersUpload.explain}
        </Txt>
      </View>
      <Button kind="primary" icon="camera-outline" label={m.papersUpload.takePhoto} disabled={busy} onPress={() => photo("camera")} />
      <Button icon="image-outline" label={m.papersUpload.choosePhoto} disabled={busy} onPress={() => photo("library")} />
      <Button icon="document-outline" label={m.papersUpload.choosePdf} disabled={busy} onPress={pdf} />
      {busy && (
        <Card>
          <Txt tone="muted">{m.papersUpload.reading}</Txt>
        </Card>
      )}
      {added && (
        <Card style={{ backgroundColor: theme.goodSoft }}>
          <Txt color={theme.good} variant="bodyStrong">
            {m.papersUpload.added(added.questions.length)}
          </Txt>
        </Card>
      )}
      {error !== "" && <Txt color={theme.high}>{error}</Txt>}
      <Txt variant="small" style={styles.center}>
        {m.papersUpload.privacy}
      </Txt>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: spacing.lg, gap: spacing.md },
  head: { alignItems: "center", gap: spacing.sm, marginBottom: spacing.md },
  center: { textAlign: "center" },
});
