// One import per weight: each package's main entry requires every weight and italic (51 files), and Metro would ship
// all of them in the APK. These subpaths pull in only the 8 files we use.
import { Caveat_600SemiBold } from "@expo-google-fonts/caveat/600SemiBold"
import { Fraunces_500Medium } from "@expo-google-fonts/fraunces/500Medium"
import { Fraunces_600SemiBold } from "@expo-google-fonts/fraunces/600SemiBold"
import { IBMPlexMono_500Medium } from "@expo-google-fonts/ibm-plex-mono/500Medium"
import { IBMPlexMono_600SemiBold } from "@expo-google-fonts/ibm-plex-mono/600SemiBold"
import { IBMPlexSans_400Regular } from "@expo-google-fonts/ibm-plex-sans/400Regular"
import { IBMPlexSans_500Medium } from "@expo-google-fonts/ibm-plex-sans/500Medium"
import { IBMPlexSans_600SemiBold } from "@expo-google-fonts/ibm-plex-sans/600SemiBold"

/** The same families and weights as the web app (apps/web/app/layout.tsx). Loaded once in the root layout. */
export const fontAssets = {
  IBMPlexSans_400Regular,
  IBMPlexSans_500Medium,
  IBMPlexSans_600SemiBold,
  Fraunces_500Medium,
  Fraunces_600SemiBold,
  IBMPlexMono_500Medium,
  IBMPlexMono_600SemiBold,
  Caveat_600SemiBold,
}

/**
 * Android can't pick a weight from one family name plus `fontWeight`, so each weight is its own family.
 * Use these names, never `fontWeight`.
 */
export const fonts = {
  sans: "IBMPlexSans_400Regular",
  sansMedium: "IBMPlexSans_500Medium",
  sansSemiBold: "IBMPlexSans_600SemiBold",
  heading: "Fraunces_600SemiBold",
  headingMedium: "Fraunces_500Medium",
  mono: "IBMPlexMono_500Medium",
  monoSemiBold: "IBMPlexMono_600SemiBold",
  hand: "Caveat_600SemiBold",
} as const
