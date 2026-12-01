import { QueryClientProvider } from "@tanstack/react-query"
import { useFonts } from "expo-font"
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from "expo-router"
import * as SplashScreen from "expo-splash-screen"
import { StatusBar } from "expo-status-bar"
import { useEffect, useRef, useState } from "react"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { KeyboardProvider } from "react-native-keyboard-controller"

import { sheetOptions } from "@/components/ui/sheet"
import { usePushNotifications } from "@/hooks/use-push-notifications"
import { authClient } from "@/lib/auth-client"
import { queryClient } from "@/lib/queries"
import { fontAssets, useTheme } from "@/theme"

void SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontAssets)
  const { data: session, isPending } = authClient.useSession()
  const { colors, scheme } = useTheme()
  const userId = useRef<string | null>(null)
  usePushNotifications(session?.user.id)

  // Never show one account's cached data to the next one: drop it when an account signs out (or is swapped).
  // Not on sign-in: the cache is empty then, and clearing it would orphan the queries the new tabs just started,
  // leaving them "pending" forever (clear() doesn't notify mounted observers).
  useEffect(() => {
    const id = session?.user.id ?? null
    if (userId.current !== null && userId.current !== id) queryClient.clear()
    userId.current = id
  }, [session?.user.id])

  // Wait for fonts and the first session check only once, behind the splash screen. better-auth flips `isPending` back
  // to true on every re-check while signed out (right after sign-in or sign-out), and returning null then unmounted the
  // whole app, so it flashed and mounted again
  const [booted, setBooted] = useState(false)
  const ready = booted || ((fontsLoaded || fontError) && !isPending)
  if (ready && !booted) setBooted(true)
  useEffect(() => {
    if (ready) void SplashScreen.hideAsync()
  }, [ready])
  if (!ready) return null

  const base = scheme === "dark" ? DarkTheme : DefaultTheme
  const navigationTheme: Theme = {
    ...base,
    colors: {
      ...base.colors,
      background: colors.background,
      card: colors.card,
      text: colors.foreground,
      border: colors.border,
      primary: colors.primary,
    },
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider value={navigationTheme}>
            <StatusBar style={scheme === "dark" ? "light" : "dark"} />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
              }}
            >
              <Stack.Protected guard={!!session}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="analysis/[id]" />
                <Stack.Screen name="sign-out" options={sheetOptions(colors)} />
              </Stack.Protected>
              <Stack.Protected guard={!session}>
                <Stack.Screen name="sign-in" />
                <Stack.Screen name="sign-in-options" options={sheetOptions(colors)} />
              </Stack.Protected>
            </Stack>
          </ThemeProvider>
        </QueryClientProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  )
}
