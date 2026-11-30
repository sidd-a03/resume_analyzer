import { StyleSheet, View, type ViewProps } from "react-native"

import { radius, space, useTheme } from "@/theme"

/** The web's `rounded-xl border bg-card` panel, with its soft "paper" shadow. */
export function Card({ style, ...props }: ViewProps) {
  const { colors, scheme } = useTheme()
  return (
    <View
      {...props}
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
        scheme === "light" && styles.paper,
        style,
      ]}
    />
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xxl, borderWidth: 1, padding: space.xl },
  paper: {
    shadowColor: "#1d1c19",
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 2,
  },
})
