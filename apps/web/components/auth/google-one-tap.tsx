"use client"

import { useEffect, useRef } from "react"

import { googleClientId } from "@/constants/auth"
import { authClient } from "@/lib/auth-client"

/**
 * Google's "Continue as …" prompt for signed-out visitors on the public pages. Signing in from it lands on the
 * dashboard. Browsers that block it (Brave, Firefox, strict privacy settings) simply never show it; the regular
 * sign-in dialog still works.
 */
export function GoogleOneTap() {
  const { data: session, isPending } = authClient.useSession()
  const prompted = useRef(false)

  useEffect(() => {
    if (!googleClientId || isPending || session || prompted.current) return
    prompted.current = true
    void authClient.oneTap({ callbackURL: new URL("/dashboard", window.location.origin).toString() })
  }, [isPending, session])

  return null
}
