import { useMutation, useQuery } from "@tanstack/react-query"
import { Image } from "expo-image"
import { router } from "expo-router"
import * as WebBrowser from "expo-web-browser"
import { ExternalLink, KeyRound, LogOut } from "lucide-react-native"
import { PressableScale } from "pressto"
import { ScrollView, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { useTabBarSpace } from "@/components/tab-bar"
import { ScreenHeader } from "@/components/screen-header"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Text } from "@/components/ui/text"
import { authClient } from "@/lib/auth-client"
import { webURL } from "@/lib/config"
import { queryClient } from "@/lib/queries"
import { radius, space, useTheme } from "@/theme"

const passkeysKey = ["passkeys"]
const addedOn = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
})

const initials = (name: string) =>
  name
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()

export default function SettingsScreen() {
  const insets = useSafeAreaInsets()
  const bottomSpace = useTabBarSpace()
  const { colors } = useTheme()
  const { data: session } = authClient.useSession()
  const user = session?.user

  const passkeys = useQuery({
    queryKey: passkeysKey,
    queryFn: async () => {
      const { data, error } = await authClient.passkey.listUserPasskeys()
      if (error) throw new Error(error.message ?? "Couldn't load passkeys")
      return data
    },
  })

  const addPasskey = useMutation({
    // No name: the API labels it by provider ("Google Password Manager") or device
    mutationFn: async () => {
      const result = await authClient.passkey.addPasskey()
      if (result.error) throw result.error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: passkeysKey }),
  })

  const removePasskey = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await authClient.passkey.deletePasskey({ id })
      if (error) throw error
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: passkeysKey }),
  })

  // expo-better-auth-passkey's codes (not the web client's REGISTRATION_CANCELLED / PREVIOUSLY_REGISTERED)
  const addError = addPasskey.error as { code?: string; message?: string } | null
  const addErrorMessage =
    !addError || addError.code === "ERROR_CEREMONY_ABORTED"
      ? null
      : addError.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED"
        ? "This phone already has a passkey for your account."
        : `Couldn't add the passkey. Please try again.${__DEV__ ? ` (${addError.code}: ${addError.message})` : ""}`

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.xl, paddingBottom: bottomSpace }]}
    >
      <ScreenHeader eyebrow="Settings" title="Your account" />

      {user && (
        <Card style={styles.profile}>
          {user.image ? (
            <Image source={user.image} style={styles.avatar} contentFit="cover" transition={150} />
          ) : (
            <View style={[styles.avatar, styles.initials, { backgroundColor: colors.accent }]}>
              <Text variant="bodyMedium">{initials(user.name)}</Text>
            </View>
          )}
          <View style={styles.flex}>
            <Text variant="bodyMedium" numberOfLines={1}>
              {user.name}
            </Text>
            <Text variant="small" tone="mutedForeground" numberOfLines={1}>
              {user.email}
            </Text>
          </View>
        </Card>
      )}

      <Text variant="heading" style={styles.section}>
        Passkeys
      </Text>
      <Card style={styles.gap}>
        <Text variant="small" tone="mutedForeground">
          Sign in with your fingerprint or screen lock. Nothing to type, and nothing to phish.
        </Text>

        {passkeys.isError && (
          <Text variant="small" tone="destructive">
            Couldn&apos;t load your passkeys.{__DEV__ ? ` (${passkeys.error.message})` : ""}
          </Text>
        )}

        {passkeys.data?.map((passkey) => (
          <View key={passkey.id} style={[styles.passkey, { borderColor: colors.border }]}>
            <KeyRound size={18} color={colors.foreground} />
            <View style={styles.flex}>
              <Text variant="bodyMedium" numberOfLines={1}>
                {passkey.name || "Passkey"}
              </Text>
              <Text variant="small" tone="mutedForeground">
                Added {addedOn.format(new Date(passkey.createdAt))}
              </Text>
            </View>
            <PressableScale
              onPress={() => removePasskey.mutate(passkey.id)}
              disabled={removePasskey.isPending}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${passkey.name || "passkey"}`}
              hitSlop={8}
            >
              <Text variant="small" tone="destructive">
                Remove
              </Text>
            </PressableScale>
          </View>
        ))}

        <Button
          variant="outline"
          label="Add a passkey"
          icon={<KeyRound size={18} color={colors.foreground} />}
          loading={addPasskey.isPending}
          onPress={() => addPasskey.mutate()}
        />
        {addErrorMessage && (
          <Text variant="small" tone="destructive" accessibilityRole="alert">
            {addErrorMessage}
          </Text>
        )}
      </Card>

      <Text variant="heading" style={styles.section}>
        On the website
      </Text>
      <Card style={styles.gap}>
        <Text variant="small" tone="mutedForeground">
          Buying credits, connected accounts and deleting your data live on the website.
        </Text>
        <Button
          variant="outline"
          label="Open ResumeLens on the web"
          icon={<ExternalLink size={18} color={colors.foreground} />}
          onPress={() => void WebBrowser.openBrowserAsync(`${webURL}/settings`)}
        />
      </Card>

      <Button
        variant="ghost"
        label="Sign out"
        icon={<LogOut size={18} color={colors.destructive} />}
        onPress={() => router.push("/sign-out")}
        style={styles.signOut}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.xl },
  flex: { flex: 1, gap: 2 },
  gap: { gap: space.md },
  profile: { flexDirection: "row", alignItems: "center", gap: space.lg },
  avatar: { width: 52, height: 52, borderRadius: radius.pill },
  initials: { alignItems: "center", justifyContent: "center" },
  section: { marginTop: space.xxl, marginBottom: space.md },
  passkey: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  signOut: { marginTop: space.xl },
})
