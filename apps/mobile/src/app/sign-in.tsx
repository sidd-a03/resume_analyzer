import { router } from "expo-router"
import { ArrowRight } from "lucide-react-native"
import { StyleSheet, View } from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ScoreBadge } from "@/components/ui/score-badge"
import { Text } from "@/components/ui/text"
import { space, useTheme } from "@/theme"

/** A made-up report, only to show what the app gives you */
const sampleFixes = [
  "Lead with the result: “Cut build time 40%”",
  "Add the missing keywords: Docker, CI/CD",
  "Trim the summary to two lines",
]

/** The welcome screen. "Get started" opens the sign-in options sheet (sign-in-options.tsx). */
export default function SignInScreen() {
  const { colors } = useTheme()

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.hero}>
        <Text variant="label" tone="mutedForeground">
          ResumeLens
        </Text>
        <Text variant="title" style={styles.title}>
          Know what recruiters see in your resume.
        </Text>
        <Text tone="mutedForeground">
          Get a score, clear fixes and better bullet points. Match it to any job description.
        </Text>
      </View>

      <View style={styles.preview} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Card style={styles.sample}>
          <View style={styles.sampleHead}>
            <View style={styles.flex}>
              <Text variant="label" tone="mutedForeground">
                Sample report
              </Text>
              <Text variant="heading">Frontend Engineer</Text>
            </View>
            <ScoreBadge score={82} />
          </View>
          {sampleFixes.map((fix) => (
            <View key={fix} style={[styles.fix, { borderColor: colors.border }]}>
              <View style={[styles.dot, { backgroundColor: colors.pen }]} />
              <Text variant="small" style={styles.flex}>
                {fix}
              </Text>
            </View>
          ))}
        </Card>
        <Text variant="hand" tone="pen" style={styles.note}>
          no passwords, ever →
        </Text>
      </View>

      <View style={styles.footer}>
        <Button
          label="Get started"
          icon={<ArrowRight size={19} color={colors.primaryForeground} />}
          onPress={() => router.push("/sign-in-options")}
        />
        <Text variant="small" tone="mutedForeground" style={styles.center}>
          By continuing you agree to our Terms and Privacy Policy.
        </Text>
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, paddingHorizontal: space.xl },
  flex: { flex: 1 },
  center: { textAlign: "center" },
  hero: { gap: space.md, paddingTop: space.xxl },
  title: { fontSize: 36, lineHeight: 42 },
  preview: { flex: 1, justifyContent: "center", gap: space.lg },
  sample: { gap: space.md, transform: [{ rotate: "-1.5deg" }] },
  sampleHead: { flexDirection: "row", alignItems: "center", gap: space.md, marginBottom: space.xs },
  fix: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  note: { alignSelf: "flex-end", transform: [{ rotate: "-3deg" }] },
  footer: { gap: space.md, paddingBottom: space.lg },
})
