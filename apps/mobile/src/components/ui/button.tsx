import type { ReactNode } from "react"
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native"
import { PressableScale } from "pressto"

import { Text } from "@/components/ui/text"
import { fonts, radius, space, useTheme } from "@/theme"

type ButtonProps = {
  label: string
  onPress: () => void
  variant?: "primary" | "outline" | "ghost"
  icon?: ReactNode
  loading?: boolean
  disabled?: boolean
  style?: StyleProp<ViewStyle>
}

/** The app's one button. Built on pressto's PressableScale, so it shrinks a little under the finger. */
export function Button({ label, onPress, variant = "primary", icon, loading, disabled, style }: ButtonProps) {
  const { colors } = useTheme()
  const inactive = disabled || loading

  const surface =
    variant === "primary"
      ? { backgroundColor: colors.primary, borderColor: colors.primary }
      : variant === "outline"
        ? { backgroundColor: colors.card, borderColor: colors.border }
        : { backgroundColor: "transparent", borderColor: "transparent" }
  const textColor = variant === "primary" ? colors.primaryForeground : colors.foreground

  return (
    <PressableScale
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={[styles.base, surface, inactive && styles.inactive, style]}
    >
      <View style={styles.row}>
        {loading ? <ActivityIndicator size="small" color={textColor} /> : icon}
        <Text style={[styles.label, { color: textColor }]}>{label}</Text>
      </View>
    </PressableScale>
  )
}

const styles = StyleSheet.create({
  base: {
    height: 50,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingHorizontal: space.lg,
    justifyContent: "center",
  },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.md },
  label: { fontFamily: fonts.sansMedium, fontSize: 15.5 },
  inactive: { opacity: 0.55 },
})
