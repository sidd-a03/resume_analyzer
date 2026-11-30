"use client"

import { KeyRound, Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState, useSyncExternalStore } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { authClient } from "@/lib/auth-client"
import type { UserPasskey } from "@/lib/session"

const addedOn = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" })

const noSubscribe = () => () => {}
/** WebAuthn exists in every current browser, but not in some in-app browsers and old WebViews */
const useSupportsPasskeys = () =>
  useSyncExternalStore(noSubscribe, () => typeof window.PublicKeyCredential !== "undefined", () => true)

/** Add a passkey to sign in with Face ID, a fingerprint or a screen lock instead of Google/GitHub. */
export function PasskeysCard({ passkeys }: { passkeys: UserPasskey[] }) {
  const router = useRouter()
  const supported = useSupportsPasskeys()
  const [pending, setPending] = useState<string | null>(null)

  async function add() {
    setPending("add")
    // No name: the API labels it by provider ("Google Password Manager") or device, and a client name would win
    const result = await authClient.passkey.addPasskey()
    setPending(null)
    if (result.error) {
      if ("code" in result.error && result.error.code === "REGISTRATION_CANCELLED") return
      if ("code" in result.error && result.error.code === "PREVIOUSLY_REGISTERED") {
        toast.error("This device already has a passkey for your account.")
        return
      }
      toast.error("Couldn't add the passkey. Please try again.")
      return
    }
    toast.success("Passkey added. You can now use it to sign in.")
    router.refresh()
  }

  async function remove(passkey: UserPasskey) {
    setPending(passkey.id)
    const { error } = await authClient.passkey.deletePasskey({ id: passkey.id })
    setPending(null)
    if (error) {
      toast.error("Couldn't remove the passkey. Please try again.")
      return
    }
    toast.success("Passkey removed")
    router.refresh()
  }

  return (
    <section aria-labelledby="passkeys-heading" className="rounded-xl border bg-card p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="passkeys-heading" className="text-xl font-semibold">
            Passkeys
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in with your fingerprint, face or screen lock. Nothing to type, and nothing to phish.
          </p>
        </div>
        <Button size="sm" disabled={!supported || pending !== null} onClick={add} className="shrink-0">
          {pending === "add" ? <Loader2 className="animate-spin" /> : <KeyRound />}
          Add a passkey
        </Button>
      </div>

      {!supported && (
        <p className="mt-3 text-xs text-muted-foreground">
          This browser doesn&apos;t support passkeys. Try Chrome, Safari, Edge or Firefox.
        </p>
      )}

      {passkeys.length > 0 && (
        <ul className="mt-6 divide-y rounded-lg border">
          {passkeys.map((passkey) => (
            <li key={passkey.id} className="flex items-center justify-between gap-4 p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg border bg-background">
                  <KeyRound className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-medium">{passkey.name || "Passkey"}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    Added {addedOn.format(new Date(passkey.createdAt))}
                    {passkey.backedUp ? " · Synced to your password manager" : " · Only on this device"}
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" disabled={pending !== null} onClick={() => remove(passkey)}>
                {pending === passkey.id && <Loader2 className="animate-spin" />}
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
