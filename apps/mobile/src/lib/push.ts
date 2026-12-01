import type { RegisterPushTokenInput } from "@repo/validation"
import Constants from "expo-constants"
import * as Notifications from "expo-notifications"
import { AndroidImportance } from "expo-notifications"
import * as SecureStore from "expo-secure-store"
import { Platform } from "react-native"

import { apiFetch } from "@/lib/api"

const CHANNEL_ID = "analyses"
const TOKEN_KEY = "resumelens.pushToken"

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

/** Pushes are a nice-to-have: log quietly, and only interrupt with an alert in dev builds */
function reportPushError(message: string, error?: unknown) {
  console.warn(message, error ?? "")
  if (__DEV__) alert(error ? `${message}: ${String(error)}` : message)
}


export async function registerForPush({ prompt }: { prompt: boolean }) {
  try {
    if (Platform.OS === "android") {
      // Android 13+ only shows the permission prompt once a channel exists
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: "Analysis results",
        description: "When a resume review finishes or fails",
        importance: AndroidImportance.HIGH,
      })
    }

    let { status } = await Notifications.getPermissionsAsync()
    if (status !== "granted" && prompt) status = (await Notifications.requestPermissionsAsync()).status

    if (status !== "granted") return

    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined
    if (!projectId) return reportPushError("Push: no extra.eas.projectId in app.json")

    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId })

    const body: RegisterPushTokenInput = { 
      token, 
      platform: Platform.OS === "ios" ? "ios" : "android" 
    }

    await apiFetch("/push-tokens", { 
      method: "POST", 
      body 
    })

    await SecureStore.setItemAsync(TOKEN_KEY, token)
  } catch (error) {
    reportPushError("Push registration failed", error)
  }
}

/** Before signing out: stop pushes for this account on this phone. Needs the session, so call it first. */
export async function unregisterPush() {
  try {
    const token = await SecureStore.getItemAsync(TOKEN_KEY)
    if (!token) return
    await apiFetch("/push-tokens", { 
      method: "DELETE", 
      body: { token } 
    })
    await SecureStore.deleteItemAsync(TOKEN_KEY)
  } catch (error) {
    console.warn("Push unregistration failed", error)
  }
}
