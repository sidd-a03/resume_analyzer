import { router } from "expo-router"

import { Button } from "@/components/ui/button"
import { SheetBody } from "@/components/ui/sheet"
import { Text } from "@/components/ui/text"
import { authClient } from "@/lib/auth-client"
import { unregisterPush } from "@/lib/push"

export default function SignOutSheet() {
  return (
    <SheetBody>
      <Text variant="heading">Sign out?</Text>
      <Text tone="mutedForeground">You&apos;ll need Google, GitHub or a passkey to sign back in.</Text>
      <Button
        label="Sign out"
        onPress={() => {
          // Close the sheet first. Signing out swaps the whole stack (Stack.Protected), and a sheet still open then
          // is left alone at the bottom of the stack for a moment, which shows it as a full screen and warns.
          router.back()
          // Stop this phone's pushes first: removing the token needs the session
          void unregisterPush().finally(() => void authClient.signOut())
        }}
      />
      <Button variant="ghost" label="Cancel" onPress={() => router.back()} />
    </SheetBody>
  )
}
