import { KeyRound } from "lucide-react-native"
import { useState } from "react"
import { ActivityIndicator, StyleSheet, View } from "react-native"

import { GitHubIcon, GoogleIcon } from "@/components/auth/brand-icons"
import { Turnstile } from "@/components/auth/turnstile"
import { Button } from "@/components/ui/button"
import { SheetBody } from "@/components/ui/sheet"
import { Text } from "@/components/ui/text"
import { authClient, type SocialProvider } from "@/lib/auth-client"
import { space, useTheme } from "@/theme"

type Pending = SocialProvider | "passkey" | null

/**
 * The sign-in sheet, opened from the welcome screen. A route, so each opening mounts it fresh (and a fresh Turnstile).
 * Once signed in, the root layout's Stack.Protected swaps the whole stack for the tabs.
 */
export default function SignInOptionsSheet() {
  const { colors } = useTheme()
  const [pending, setPending] = useState<Pending>(null)
  const [error, setError] = useState<string | null>(null)
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaKey, setCaptchaKey] = useState(0)
  const [needsInteraction, setNeedsInteraction] = useState(false)

  // A Turnstile token works once, so every attempt gets a fresh widget
  function resetCaptcha() {
    setCaptchaToken(null)
    setNeedsInteraction(false)
    setCaptchaKey((k) => k + 1)
  }

  async function signInWith(provider: SocialProvider) {
    if (!captchaToken) return
    setPending(provider)
    setError(null)
    // Opens the provider in the system browser and comes back through resumelens://
    const { error } = await authClient.signIn.social({
      provider,
      callbackURL: "/",
      fetchOptions: { headers: { "x-captcha-response": captchaToken } },
    })
    setPending(null)
    resetCaptcha()
    if (error) setError(error.message ?? "Couldn't sign in. Please try again.")
  }

  // No Turnstile: a passkey is already proof of a person holding a device
  async function signInWithPasskey() {
    setPending("passkey")
    setError(null)
    const result = await authClient.signIn.passkey()
    setPending(null)
    if (result.error) {
      // expo-better-auth-passkey: a closed prompt is ERROR_CEREMONY_ABORTED; AUTH_CANCELLED means it failed
      const { code, message } = result.error as { code?: string; message?: string }
      if (code === "ERROR_CEREMONY_ABORTED") return
      const dev = __DEV__ ? ` (${code}: ${message})` : ""
      // The phone still offered a passkey the account no longer has (removed in Settings; the phone keeps its copy)
      if (code === "PASSKEY_NOT_FOUND") {
        return setError(
          `That passkey was removed from your account. Delete it from your phone's password manager (Samsung Pass or Google Password Manager), then sign in with Google or GitHub.${dev}`,
        )
      }
      setError(
        `Couldn't sign in with a passkey. If this phone has none for ResumeLens, sign in with Google or GitHub, then add one in Settings.${dev}`,
      )
    }
  }

  return (
    <SheetBody>
      <View style={styles.head}>
        <Text variant="heading">Sign in</Text>
        <Text variant="small" tone="mutedForeground">
          New here? Signing in creates your account.
        </Text>
      </View>

      <Button
        variant="outline"
        label="Continue with Google"
        icon={<GoogleIcon />}
        loading={pending === "google"}
        disabled={pending !== null || !captchaToken}
        onPress={() => signInWith("google")}
      />
      <Button
        variant="outline"
        label="Continue with GitHub"
        icon={<GitHubIcon color={colors.foreground} />}
        loading={pending === "github"}
        disabled={pending !== null || !captchaToken}
        onPress={() => signInWith("github")}
      />

      <Turnstile key={captchaKey} onToken={setCaptchaToken} onInteractive={() => setNeedsInteraction(true)} />
      {!captchaToken && (
        <View style={styles.status} accessibilityLiveRegion="polite">
          {!needsInteraction && <ActivityIndicator size="small" color={colors.mutedForeground} />}
          <Text variant="small" tone="mutedForeground">
            {needsInteraction ? "Complete the quick check above to continue." : "Running a quick security check…"}
          </Text>
        </View>
      )}

      <View style={styles.divider}>
        <View style={[styles.rule, { backgroundColor: colors.border }]} />
        <Text variant="label" tone="mutedForeground">
          or
        </Text>
        <View style={[styles.rule, { backgroundColor: colors.border }]} />
      </View>

      <Button
        label="Sign in with a passkey"
        icon={<KeyRound size={19} color={colors.primaryForeground} />}
        loading={pending === "passkey"}
        disabled={pending !== null}
        onPress={signInWithPasskey}
      />

      {error && (
        <Text variant="small" tone="destructive" style={styles.center} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </SheetBody>
  )
}

const styles = StyleSheet.create({
  head: { gap: space.xs, marginBottom: space.sm },
  center: { textAlign: "center" },
  status: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
  divider: { flexDirection: "row", alignItems: "center", gap: space.md, marginVertical: space.xs },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
})
