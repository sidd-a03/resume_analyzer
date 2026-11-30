import { useColorScheme } from "react-native"

import { palette, type ColorScheme, type Colors } from "./colors"

export { fonts, fontAssets } from "./fonts"
export type { Colors, ColorScheme }

/** Spacing and radii mirror the web's Tailwind scale (radius 0.625rem = 10 px). */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const
export const radius = { sm: 6, md: 8, lg: 10, xl: 14, xxl: 18, pill: 999 } as const

export function useTheme(): { scheme: ColorScheme; colors: Colors } {
  const scheme: ColorScheme = useColorScheme() === "dark" ? "dark" : "light"
  return { scheme, colors: palette[scheme] }
}
