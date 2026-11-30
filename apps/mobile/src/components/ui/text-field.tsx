import { useState } from "react"
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native"

import { Text } from "@/components/ui/text"
import { fonts, radius, space, useTheme } from "@/theme"

type TextFieldProps = Omit<TextInputProps, "style"> & {
  label: string
  /** Shown after the label in muted text, e.g. "(optional)" */
  labelNote?: string
  hint?: string
  /** Shown under the field in place of `footer` and turns the border red */
  error?: string | null
  footer?: React.ReactNode
}

/** The web's Label + Input/Textarea: card background, border that darkens on focus. */
export function TextField({ label, labelNote, hint, error, footer, multiline, ...input }: TextFieldProps) {
  const { colors } = useTheme()
  const [focused, setFocused] = useState(false)
  const borderColor = error ? colors.destructive : focused ? colors.foreground : colors.border

  return (
    <View style={styles.field}>
      <Text variant="bodyMedium">
        {label}
        {labelNote && <Text tone="mutedForeground"> {labelNote}</Text>}
      </Text>
      {hint && (
        <Text variant="small" tone="mutedForeground">
          {hint}
        </Text>
      )}
      <TextInput
        {...input}
        multiline={multiline}
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholderTextColor={colors.mutedForeground}
        selectionColor={colors.pen}
        cursorColor={colors.foreground}
        onFocus={(e) => {
          setFocused(true)
          input.onFocus?.(e)
        }}
        onBlur={(e) => {
          setFocused(false)
          input.onBlur?.(e)
        }}
        style={[
          styles.input,
          multiline && styles.multiline,
          { color: colors.foreground, backgroundColor: colors.card, borderColor },
        ]}
      />
      {error ? (
        <Text variant="small" tone="destructive">
          {error}
        </Text>
      ) : (
        footer
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  input: {
    fontFamily: fonts.sans,
    fontSize: 15,
    borderWidth: 1,
    borderRadius: radius.xl,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 48,
  },
  multiline: { minHeight: 160, textAlignVertical: "top", paddingTop: space.md },
})
