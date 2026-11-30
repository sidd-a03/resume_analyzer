import type { ReactNode } from "react"
import { StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { radius, space, type Colors } from "@/theme"

/**
 * Screen options that turn a Stack route into a bottom sheet sized to its content (react-native-screens'
 * `formSheet`; Material BottomSheetBehavior on Android). Open it with `router.push`, close it with `router.back()`.
 *
 * Why a route and not `@expo/ui`'s BottomSheet: on Android that one opens in its own native window, outside React
 * Native's root, so React Native pressables inside it never receive a tap.
 */
export function sheetOptions(colors: Colors) {
  return {
    presentation: "formSheet",
    sheetAllowedDetents: "fitToContents",
    sheetGrabberVisible: true,
    sheetCornerRadius: radius.xxl * 1.5,
    contentStyle: { backgroundColor: colors.card },
  } as const
}

/** The padded body of a sheet route, clear of the gesture bar. */
export function SheetBody({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return <View style={[styles.body, { paddingBottom: insets.bottom + space.xl }]}>{children}</View>
}

const styles = StyleSheet.create({
  body: { gap: space.md, paddingHorizontal: space.xl, paddingTop: space.xxl },
})
