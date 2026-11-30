import { StyleSheet, View } from "react-native"

import { Text } from "@/components/ui/text"
import { space } from "@/theme"

/** Eyebrow + Fraunces title + one line of description, like the web's PageHeader. */
export function ScreenHeader({ eyebrow, title, description }: { eyebrow?: string; title: string; description?: string }) {
  return (
    <View style={styles.header}>
      {eyebrow && (
        <Text variant="label" tone="mutedForeground">
          {eyebrow}
        </Text>
      )}
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {description && <Text tone="mutedForeground">{description}</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  header: { gap: space.sm, marginBottom: space.xl },
})
