import { hasBidiControls, RESUME_UPLOAD } from "@repo/validation"
import { useMutation } from "@tanstack/react-query"
import * as DocumentPicker from "expo-document-picker"
import { CircleAlert, FileText, FileUp, X } from "lucide-react-native"
import { PressableScale } from "pressto"
import { useState } from "react"
import { ActivityIndicator, StyleSheet, View } from "react-native"
import Animated, { useAnimatedStyle, withTiming } from "react-native-reanimated"

import { Text } from "@/components/ui/text"
import type { UploadedResume } from "@/lib/analysis"
import { apiUpload, ApiError } from "@/lib/api"
import { radius, space, useTheme } from "@/theme"

export type AcceptedResume = Pick<UploadedResume, "id" | "fileName" | "sizeBytes" | "pages">

type Phase =
  | { kind: "idle" }
  | { kind: "uploading"; fileName: string; validating: boolean }
  | { kind: "rejected"; title: string; message: string }

const reject = (title: string, message: string): Phase => ({ kind: "rejected", title, message })

const maxMegabytes = RESUME_UPLOAD.maxBytes / (1024 * 1024)
const tooLarge = `That file is over ${maxMegabytes} MB. Export a smaller PDF.`

const formatBytes = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`

/** The checks we can make before uploading. The API checks everything again (pages, text, real PDF). */
function quickCheck(file: DocumentPicker.DocumentPickerAsset): Phase | null {
  if (hasBidiControls(file.name)) {
    return reject(
      "Unsafe file name",
      "This file name has hidden characters that disguise its type. Rename it and try again.",
    )
  }
  const looksLikePdf = file.mimeType === RESUME_UPLOAD.mimeType || file.name.toLowerCase().endsWith(".pdf")
  if (!looksLikePdf) return reject("Not a PDF", "Upload your resume as a PDF file.")
  if (file.size === 0) return reject("Empty file", "That file is empty. Try exporting it again.")
  if (file.size !== undefined && file.size > RESUME_UPLOAD.maxBytes) return reject("File too large", tooLarge)
  return null
}

/** Same mapping as the web dropzone: the API's messages are written for people, so most are shown as-is */
function rejection(error: unknown): Phase {
  if (!(error instanceof ApiError)) return reject("Upload failed", "Something went wrong. Try again.")
  switch (error.status) {
    case 400:
      return reject("Not a PDF", error.message)
    case 401:
      return reject("Signed out", "Your session expired. Sign in again, then upload.")
    case 413:
      return reject("File too large", tooLarge)
    case 422: // scanned, password-protected, too many pages or damaged
      return reject("Can't use this PDF", error.message)
    case 429: // another upload still running, or too many in a minute
      return reject("One moment", error.message)
    default:
      return reject("Upload failed", error.message)
  }
}

/** Step 1 of Analyze: pick a PDF from the phone, upload it with progress, then show it as the chosen resume. */
export function ResumePicker({
  accepted,
  onAccepted,
  onRemove,
}: {
  accepted: AcceptedResume | null
  onAccepted: (resume: AcceptedResume) => void
  onRemove: () => void
}) {
  const { colors } = useTheme()
  const [phase, setPhase] = useState<Phase>({ kind: "idle" })
  const [progress, setProgress] = useState(0)

  const upload = useMutation({
    mutationFn: (file: DocumentPicker.DocumentPickerAsset) =>
      apiUpload<UploadedResume>(
        "/uploads/upload",
        { uri: file.uri, name: file.name, type: RESUME_UPLOAD.mimeType },
        (fraction) => {
          // The last stretch is the server reading the PDF, so the bar stops short of full until it answers
          setProgress(0.05 + fraction * 0.85)
          if (fraction >= 1) setPhase((p) => (p.kind === "uploading" ? { ...p, validating: true } : p))
        },
      ),
  })

  const bar = useAnimatedStyle(() => ({ width: `${withTiming(progress * 100, { duration: 200 })}%` }))

  async function pick() {
    const result = await DocumentPicker.getDocumentAsync({ type: RESUME_UPLOAD.mimeType, copyToCacheDirectory: true })
    const file = result.canceled ? undefined : result.assets[0]
    if (!file) return

    const problem = quickCheck(file)
    if (problem) {
      setPhase(problem)
      return
    }

    setProgress(0.05)
    setPhase({ kind: "uploading", fileName: file.name, validating: false })
    try {
      const resume = await upload.mutateAsync(file)
      setPhase({ kind: "idle" })
      onAccepted({ id: resume.id, fileName: resume.fileName, sizeBytes: resume.sizeBytes, pages: resume.pages })
    } catch (error) {
      setPhase(rejection(error))
    }
  }

  if (accepted) {
    const details = [formatBytes(accepted.sizeBytes), `${accepted.pages} page${accepted.pages === 1 ? "" : "s"}`]
    return (
      <View style={[styles.file, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.icon, { backgroundColor: colors.highlight }]}>
          <FileText size={20} color="#1d1c19" />
        </View>
        <View style={styles.flex}>
          <Text variant="bodyMedium" numberOfLines={1}>
            {accepted.fileName}
          </Text>
          <Text variant="small" tone="mutedForeground">
            {details.join(" · ")}
          </Text>
        </View>
        <PressableScale
          onPress={onRemove}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${accepted.fileName}`}
          hitSlop={10}
          style={styles.remove}
        >
          <X size={20} color={colors.mutedForeground} />
        </PressableScale>
      </View>
    )
  }

  if (phase.kind === "uploading") {
    return (
      <View
        style={[styles.drop, { backgroundColor: colors.card, borderColor: colors.border }]}
        accessibilityLiveRegion="polite"
      >
        <View style={styles.uploadingRow}>
          <ActivityIndicator size="small" color={colors.mutedForeground} />
          <Text variant="bodyMedium" numberOfLines={1} style={styles.flex}>
            {phase.fileName}
          </Text>
        </View>
        <View style={[styles.track, { backgroundColor: colors.muted }]}>
          <Animated.View style={[styles.fill, { backgroundColor: colors.primary }, bar]} />
        </View>
        <Text variant="small" tone="mutedForeground">
          {phase.validating ? "Checking your PDF…" : "Uploading…"}
        </Text>
      </View>
    )
  }

  return (
    <View style={styles.gap}>
      <PressableScale
        onPress={() => void pick()}
        accessibilityRole="button"
        accessibilityLabel="Choose a PDF resume"
        style={[styles.drop, styles.idle, { backgroundColor: colors.card, borderColor: colors.border }]}
      >
        <View style={[styles.icon, { backgroundColor: colors.accent }]}>
          <FileUp size={20} color={colors.foreground} />
        </View>
        <Text variant="bodyMedium">Choose a PDF</Text>
        <Text variant="small" tone="mutedForeground" style={styles.center}>
          Up to {RESUME_UPLOAD.maxPages} pages and {maxMegabytes} MB. Scanned PDFs can&apos;t be read.
        </Text>
      </PressableScale>

      {phase.kind === "rejected" && (
        <View style={[styles.problem, { borderColor: colors.destructive }]} accessibilityRole="alert">
          <CircleAlert size={18} color={colors.destructive} />
          <View style={styles.flex}>
            <Text variant="bodyMedium" tone="destructive">
              {phase.title}
            </Text>
            <Text variant="small" tone="mutedForeground">
              {phase.message}
            </Text>
          </View>
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  gap: { gap: space.md },
  center: { textAlign: "center" },
  drop: { borderWidth: 1.5, borderRadius: radius.xxl, padding: space.xl, gap: space.md },
  idle: { borderStyle: "dashed", alignItems: "center", gap: space.sm },
  icon: { width: 44, height: 44, borderRadius: radius.xl, alignItems: "center", justifyContent: "center" },
  uploadingRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  track: { height: 6, borderRadius: radius.pill, overflow: "hidden" },
  fill: { height: "100%", borderRadius: radius.pill },
  file: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.xxl,
    padding: space.lg,
  },
  remove: { padding: space.xs },
  problem: {
    flexDirection: "row",
    gap: space.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: radius.xl,
    padding: space.lg,
  },
})
