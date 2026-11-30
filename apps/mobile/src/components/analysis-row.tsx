import { router } from "expo-router"
import { FileText } from "lucide-react-native"
import { PressableScale } from "pressto"
import { StyleSheet, View } from "react-native"

import { ScoreBadge } from "@/components/ui/score-badge"
import { Text } from "@/components/ui/text"
import type { AnalysisListItem } from "@/lib/queries"
import { radius, space, useTheme } from "@/theme"

const typeLabel = { PREVIEW: "Free preview", FULL: "Full analysis", JOB_MATCH: "Job match" } as const
const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" })

export function AnalysisRow({ analysis }: { analysis: AnalysisListItem }) {
  const { colors } = useTheme()
  const running = analysis.status === "QUEUED" || analysis.status === "RUNNING"
  const failed = analysis.status === "FAILED"

  return (
    <PressableScale
      onPress={() => router.push({ pathname: "/analysis/[id]", params: { id: analysis.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${analysis.fileName}, ${typeLabel[analysis.type]}${analysis.score !== null ? `, score ${analysis.score}` : ""}`}
      style={styles.row}
    >
      <View style={[styles.icon, { backgroundColor: colors.accent, borderColor: colors.border }]}>
        <FileText size={18} color={colors.foreground} strokeWidth={1.8} />
      </View>
      <View style={styles.body}>
        <Text variant="bodyMedium" numberOfLines={1}>
          {analysis.fileName}
        </Text>
        <Text variant="small" tone={failed ? "destructive" : "mutedForeground"} numberOfLines={1}>
          {typeLabel[analysis.type]} ·{" "}
          {failed ? "Failed" : running ? "In progress…" : dateFormat.format(new Date(analysis.createdAt))}
        </Text>
      </View>
      <ScoreBadge score={analysis.score} />
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, gap: 2 },
})
