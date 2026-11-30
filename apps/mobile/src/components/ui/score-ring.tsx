import { StyleSheet, View } from "react-native"
import Svg, { Circle } from "react-native-svg"

import { scoreTone } from "@/components/ui/score-badge"
import { Text } from "@/components/ui/text"
import { fonts, useTheme } from "@/theme"

/** A 0-100 score as a ring in its band's colour (green / amber / red), with the number in the middle. */
export function ScoreRing({
  score,
  size = 120,
  strokeWidth = 10,
}: {
  score: number
  size?: number
  strokeWidth?: number
}) {
  const { colors } = useTheme()
  const r = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * r
  const clamped = Math.min(100, Math.max(0, score))

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="image"
      accessibilityLabel={`Score ${clamped} out of 100`}
    >
      <Svg width={size} height={size} style={styles.ring}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.muted} strokeWidth={strokeWidth} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors[scoreTone(clamped)]}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - clamped / 100)}
        />
      </Svg>
      <View style={StyleSheet.absoluteFill}>
        <View style={styles.center}>
          <Text style={[styles.value, { fontSize: size * 0.3, lineHeight: size * 0.36 }]}>{clamped}</Text>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  // Start the arc at 12 o'clock
  ring: { transform: [{ rotate: "-90deg" }] },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  value: { fontFamily: fonts.monoSemiBold },
})
