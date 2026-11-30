import { StyleSheet, View } from "react-native"

import { Text } from "@/components/ui/text"
import { radius, useTheme, type Colors } from "@/theme"

/** Same bands as the web (apps/web/lib/score.ts) */
export function scoreTone(score: number): keyof Colors {
  if (score >= 75) return "success"
  if (score >= 50) return "warning"
  return "destructive"
}

export function ScoreBadge({ score }: { score: number | null }) {
  const { colors } = useTheme()
  if (score === null) {
    return (
      <View style={[styles.badge, { borderColor: colors.border }]}>
        <Text variant="label" tone="mutedForeground">
          —
        </Text>
      </View>
    )
  }
  const tone = scoreTone(score)
  return (
    <View style={[styles.badge, { borderColor: colors[tone] }]}>
      <Text variant="label" tone={tone} style={styles.value}>
        {score}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: {
    minWidth: 44,
    height: 30,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  value: { fontSize: 13, letterSpacing: 0.4 },
})
