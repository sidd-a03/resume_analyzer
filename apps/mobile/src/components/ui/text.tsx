import { Text as RNText, StyleSheet, type TextProps as RNTextProps } from "react-native"

import { fonts, useTheme, type Colors } from "@/theme"

const variants = StyleSheet.create({
  /** Big Fraunces page title, like the web's PageHeader */
  title: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 36, letterSpacing: -0.4 },
  heading: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  body: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22 },
  bodyMedium: { fontFamily: fonts.sansMedium, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
  /** Uppercase mono eyebrow, like the web's "YOUR SCORE" labels */
  label: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 14, letterSpacing: 1.4, textTransform: "uppercase" },
  /** Numbers: balances, scores */
  number: { fontFamily: fonts.monoSemiBold, fontSize: 34, lineHeight: 40 },
  /** The handwritten accent the web uses sparingly */
  hand: { fontFamily: fonts.hand, fontSize: 22, lineHeight: 26 },
})

export type TextVariant = keyof typeof variants

type TextProps = RNTextProps & {
  variant?: TextVariant
  /** A theme colour name; defaults to the foreground */
  tone?: keyof Colors
}

export function Text({ variant = "body", tone = "foreground", style, ...props }: TextProps) {
  const { colors } = useTheme()
  return <RNText {...props} style={[variants[variant], { color: colors[tone] }, style]} />
}
