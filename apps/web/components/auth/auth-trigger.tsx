"use client"

import Link from "next/link"
import type { ComponentProps } from "react"

import { useAuthDialog } from "@/components/auth/auth-dialog"
import { Button, buttonVariants } from "@/components/ui/button"
import { authClient } from "@/lib/auth-client"
import { cn } from "@/lib/utils"

/**
 * Any "Sign in" / "Get started" button. Visitors get the shared auth dialog; signed-in users get a
 * link to `signedInHref` instead (same look), so a CTA never asks someone to sign in twice.
 * `callbackPath` is where visitors land after signing in (default /dashboard).
 */
export function AuthTrigger({
  onClick,
  signedInHref = "/dashboard",
  callbackPath,
  variant,
  size,
  className,
  children,
  ...props
}: ComponentProps<typeof Button> & { signedInHref?: string; callbackPath?: string }) {
  const { data: session } = authClient.useSession()
  const { openAuth } = useAuthDialog()

  if (session) {
    return (
      <Link href={signedInHref} className={cn(buttonVariants({ variant, size }), className)}>
        {children}
      </Link>
    )
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      className={className}
      onClick={(event) => {
        onClick?.(event)
        openAuth({ callbackPath })
      }}
      {...props}
    >
      {children}
    </Button>
  )
}
