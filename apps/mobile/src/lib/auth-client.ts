import { expoClient } from "@better-auth/expo/client"
import { createAuthClient } from "better-auth/react"
import { expoPasskeyClient } from "expo-better-auth-passkey"
import * as SecureStore from "expo-secure-store"

import { apiURL, appScheme } from "@/lib/config"

export const authClient = createAuthClient({
  baseURL: apiURL,
  plugins: [
    expoClient({ 
      scheme: appScheme, 
      storagePrefix: "resumelens", 
      storage: SecureStore 
    }), 
    expoPasskeyClient()
  ],
})

export type SocialProvider = "google" | "github"
