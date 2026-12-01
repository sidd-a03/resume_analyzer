import * as Notifications from "expo-notifications"
import { router } from "expo-router"
import { useEffect, useRef } from "react"

import { registerForPush } from "@/lib/push"
import { queryClient } from "@/lib/queries"

/**
 * For the root layout, once signed in: registers this phone for pushes (if already allowed), refreshes data when a
 * result arrives while the app is open, and opens the screen a notification points to when it's tapped, including the
 * tap that launched the app.
 */
export function usePushNotifications(userId: string | undefined) {
  const handled = useRef<string | null>(null)
  const response = Notifications.useLastNotificationResponse()

  useEffect(() => {
    if (userId) void registerForPush({ prompt: false })
  }, [userId])

  // App open when a review finishes or fails: refresh the lists and balance (a failure refunds credits) so Home and
  // History show it now instead of on the next poll
  useEffect(() => {
    if (!userId) return
    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      const url = notification.request.content.data?.url
      if (typeof url !== "string" || !url.startsWith("/analysis/")) return
      void queryClient.invalidateQueries({ queryKey: ["analyses"] })
      void queryClient.invalidateQueries({ queryKey: ["credits"] })
    })
    return () => subscription.remove()
  }, [userId])

  useEffect(() => {
    if (!userId || !response) return
    // The same response is returned again on re-render; open it once
    const id = response.notification.request.identifier
    if (handled.current === id) return
    handled.current = id

    const url = response.notification.request.content.data?.url
    if (typeof url === "string" && url.startsWith("/analysis/")) {
      router.push({ pathname: "/analysis/[id]", params: { id: url.slice("/analysis/".length) } })
    }
  }, [userId, response])
}
