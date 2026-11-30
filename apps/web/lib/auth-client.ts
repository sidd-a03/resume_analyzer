import { passkeyClient } from "@better-auth/passkey/client"
import { adminClient, lastLoginMethodClient, oneTapClient, phoneNumberClient } from "better-auth/client/plugins"
import { createAuthClient } from "better-auth/react"

import { apiURL } from "@/constants/api"
import { googleClientId } from "@/constants/auth"
import { ac, roles } from "@/lib/access"

export const authClient = createAuthClient({
  baseURL: apiURL,
  plugins: [
    lastLoginMethodClient(),
    phoneNumberClient(),
    adminClient({ ac, roles }),
    passkeyClient(),
    oneTapClient({
      clientId: googleClientId ?? "",
      autoSelect: false,
      cancelOnTapOutside: true,
      context: "signin",
      promptOptions: { maxAttempts: 1 },
    }),
  ],
})

export type SocialProvider = "google" | "github"

export const socialProviders: SocialProvider[] = ["google", "github"]
