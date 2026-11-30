import type { BottomTabBarProps } from "expo-router/tabs"
import { History, House, ScanSearch, Settings2, type LucideIcon } from "lucide-react-native"
import { PressableScale } from "pressto"
import { useState } from "react"
import { StyleSheet, View } from "react-native"
import { useKeyboardState } from "react-native-keyboard-controller"
import Animated, { useAnimatedStyle, withSpring } from "react-native-reanimated"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg"

import { Text } from "@/components/ui/text"
import { fonts, useTheme } from "@/theme"

const BAR_HEIGHT = 64
const BAR_GAP = 12
const INSET = 5
/** Height of the fade above the solid floor */
const FADE = 28

const tabs: Record<string, { label: string; Icon: LucideIcon }> = {
  index: { label: "Home", Icon: House },
  analyze: { label: "Analyze", Icon: ScanSearch },
  history: { label: "History", Icon: History },
  settings: { label: "Settings", Icon: Settings2 },
}

/** How much bottom padding a tab screen needs so its last item can scroll out from under the floating bar. */
export function useTabBarSpace() {
  const insets = useSafeAreaInsets()
  return insets.bottom + BAR_GAP + BAR_HEIGHT + 20
}

/**
 * A floating pill in the web app's card style: card colour, hairline border, soft paper shadow. A muted highlight
 * springs to the selected tab; the selected tab is full ink, the rest muted.
 */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const { colors, scheme } = useTheme()
  const [width, setWidth] = useState(0)

  const tabWidth = width > 0 ? (width - INSET * 2) / state.routes.length : 0
  const indicator = useAnimatedStyle(() => ({
    width: tabWidth,
    transform: [{ translateX: withSpring(state.index * tabWidth, { damping: 20, stiffness: 220, mass: 0.7 }) }],
  }))
  // While typing, the floating bar would sit on the keyboard and cover the field being edited
  const keyboardOpen = useKeyboardState((keyboard) => keyboard.isVisible)
  if (keyboardOpen) return null

  return (
    <>
      <Floor color={colors.background} height={insets.bottom + BAR_GAP + BAR_HEIGHT / 2} />
      <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + BAR_GAP }]}>
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={[
            styles.bar,
            { backgroundColor: colors.card, borderColor: colors.border },
            scheme === "light" ? styles.shadowLight : styles.shadowDark,
          ]}
        >
          {tabWidth > 0 && (
            <Animated.View
              style={[styles.indicator, { backgroundColor: colors.muted, borderColor: colors.border }, indicator]}
            />
          )}

          {state.routes.map((route, index) => {
            const tab = tabs[route.name]
            if (!tab) return null
            const focused = state.index === index
            const color = focused ? colors.foreground : colors.mutedForeground

            function onPress() {
              // Same as expo-router's own tab bar: tabPress lets a focused screen scroll back to the top
              const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true })
              if (!focused && !event.defaultPrevented) navigateToTab(route.key)
            }

            return (
              <PressableScale
                key={route.key}
                onPress={onPress}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected: focused }}
                style={styles.tab}
              >
                <tab.Icon size={20} color={color} strokeWidth={focused ? 2.2 : 1.8} />
                <Text
                  style={[styles.label, { color, fontFamily: focused ? fonts.sansSemiBold : fonts.sansMedium }]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </PressableScale>
            )
          })}
        </View>
      </View>
    </>
  )
}

/**
 * The page colour behind the bar, from the screen's bottom edge up to the bar's middle, with a short fade above.
 * The app draws edge to edge, so without it content scrolls into view below the bar and behind the system
 * navigation buttons.
 */
function Floor({ color, height }: { color: string; height: number }) {
  return (
    <View pointerEvents="none" style={[styles.floor, { height: height + FADE }]}>
      <Svg width="100%" height={FADE}>
        <Defs>
          <LinearGradient id="tab-bar-fade" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={color} stopOpacity={0} />
            <Stop offset="1" stopColor={color} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={FADE} fill="url(#tab-bar-fade)" />
      </Svg>
      <View style={[styles.flex, { backgroundColor: color }]} />
    </View>
  )
}

const styles = StyleSheet.create({
  floor: { position: "absolute", left: 0, right: 0, bottom: 0 },
  flex: { flex: 1 },
  wrap: { position: "absolute", left: 20, right: 20 },
  bar: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
    borderWidth: StyleSheet.hairlineWidth * 2,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: INSET,
  },
  // The web's paper shadow; in dark mode a deeper one so the bar lifts off the near-black background
  shadowLight: {
    shadowColor: "#1d1c19",
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  shadowDark: {
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 14,
  },
  indicator: {
    position: "absolute",
    left: INSET,
    top: INSET,
    bottom: INSET,
    borderRadius: (BAR_HEIGHT - INSET * 2) / 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tab: { flex: 1, height: BAR_HEIGHT - INSET * 2, alignItems: "center", justifyContent: "center", gap: 2 },
  label: { fontSize: 11, lineHeight: 13 },
})
