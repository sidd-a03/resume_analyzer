"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "next/navigation"
import { useEffect, useRef } from "react"
import { toast } from "sonner"

import { authClient } from "@/lib/auth-client"


export function SessionWatcher() {
  const { data, isPending, error } = authClient.useSession()
  const router = useRouter()
  const queryClient = useQueryClient()
  const userId = useRef<string | null>(null)

  useEffect(() => {
    // A failed request (offline, API down) is not a sign-out
    if (isPending || error) return

    if (!data) {
      // Only react to a session this tab had: signed-out visitors never reach these pages
      if (!userId.current) return
      userId.current = null
      queryClient.clear()
      toast("You've been signed out.", { id: "signed-out" })
      router.replace("/")
      router.refresh()
      return
    }

    if (userId.current && userId.current !== data.user.id) {
      queryClient.clear()
      router.refresh()
    }
    userId.current = data.user.id
  }, [data, isPending, error, queryClient, router])

  return null
}
