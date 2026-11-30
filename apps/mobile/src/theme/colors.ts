/**
 * The web app's colour tokens (apps/web/app/globals.css), converted from OKLCH to hex because React Native has no
 * OKLCH. Keep the two in sync: when a web token changes, convert it again here.
 */
export const palette = {
  light: {
    background: "#f7f5f0",
    foreground: "#1d1c19",
    card: "#fffefa",
    primary: "#1d1c19",
    primaryForeground: "#fbfaf6",
    secondary: "#efece4",
    muted: "#efece4",
    mutedForeground: "#67635a",
    accent: "#f1ede2",
    highlight: "#ffe16a",
    pen: "#d94810",
    destructive: "#c2352b",
    success: "#2e7d4f",
    warning: "#a1620e",
    border: "#e3ded2",
  },
  dark: {
    background: "#131311",
    foreground: "#edeae2",
    card: "#1b1a17",
    primary: "#edeae2",
    primaryForeground: "#131311",
    secondary: "#24221e",
    muted: "#24221e",
    mutedForeground: "#a29d92",
    accent: "#26241f",
    highlight: "#e9c844",
    pen: "#f07040",
    destructive: "#f0685c",
    success: "#5fb97f",
    warning: "#e0a93a",
    border: "#2f2c27",
  },
} as const

export type ColorScheme = keyof typeof palette
export type Colors = { [K in keyof (typeof palette)["light"]]: string }
