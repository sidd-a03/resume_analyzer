import {
  ANALYSIS_TYPES,
  JOB_DESCRIPTION,
  JOB_TITLE,
  startAnalysisSchema,
  type AnalysisTypeName,
} from "@repo/validation"
import { useQuery } from "@tanstack/react-query"
import * as WebBrowser from "expo-web-browser"
import { Sparkles } from "lucide-react-native"
import { PressableScale } from "pressto"
import { useState, type ReactNode } from "react"
import { StyleSheet, View } from "react-native"
import { KeyboardAwareScrollView } from "react-native-keyboard-controller"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { ResumePicker, type AcceptedResume } from "@/components/analyze/resume-picker"
import { ScreenHeader } from "@/components/screen-header"
import { useTabBarSpace } from "@/components/tab-bar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Text } from "@/components/ui/text"
import { TextField } from "@/components/ui/text-field"
import { startProblem, useStartAnalysis, type StartProblem } from "@/hooks/use-start-analysis"
import { analysisTypes, costOf, pluralCredits } from "@/lib/analysis"
import { webURL } from "@/lib/config"
import { balanceQuery, pricingQuery } from "@/lib/queries"
import { fonts, radius, space, useTheme } from "@/theme"

function Step({
  index,
  title,
  disabled,
  children,
}: {
  index: number
  title: string
  disabled?: boolean
  children: ReactNode
}) {
  const { colors } = useTheme()
  return (
    <View style={[styles.step, disabled && styles.disabled]}>
      <View style={styles.stepHead}>
        <View style={[styles.stepNumber, { borderColor: colors.border, backgroundColor: colors.background }]}>
          <Text variant="label" style={styles.stepNumberText}>
            {index}
          </Text>
        </View>
        <Text variant="heading">{title}</Text>
      </View>
      {children}
    </View>
  )
}

function TypeOption({
  type,
  cost,
  selected,
  disabled,
  onSelect,
}: {
  type: AnalysisTypeName
  cost: number | undefined
  selected: boolean
  disabled: boolean
  onSelect: () => void
}) {
  const { colors } = useTheme()
  const meta = analysisTypes[type]
  return (
    <PressableScale
      onPress={onSelect}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={`${meta.label}, ${cost === 0 ? "free" : cost !== undefined ? pluralCredits(cost) : ""}`}
      style={[
        styles.option,
        { backgroundColor: colors.card, borderColor: selected ? colors.foreground : colors.border },
      ]}
    >
      <View style={styles.optionHead}>
        <View style={[styles.radio, { borderColor: selected ? colors.foreground : colors.border }]}>
          {selected && <View style={[styles.radioDot, { backgroundColor: colors.foreground }]} />}
        </View>
        <Text variant="bodyMedium" style={styles.flex}>
          {meta.label}
        </Text>
        <Text variant="label" tone="mutedForeground">
          {cost === undefined ? "" : cost === 0 ? "Free" : pluralCredits(cost)}
        </Text>
      </View>
      <Text variant="small" tone="mutedForeground">
        {meta.description}
      </Text>
    </PressableScale>
  )
}


export default function AnalyzeScreen() {
  const insets = useSafeAreaInsets()
  const bottomSpace = useTabBarSpace()
  const { colors } = useTheme()

  const [accepted, setAccepted] = useState<AcceptedResume | null>(null)
  const [type, setType] = useState<AnalysisTypeName>("PREVIEW")
  const [jobTitle, setJobTitle] = useState("")
  const [jobDescription, setJobDescription] = useState("")
  const [problem, setProblem] = useState<StartProblem | null>(null)

  const balance = useQuery(balanceQuery)
  const pricing = useQuery(pricingQuery)
  const start = useStartAnalysis()
  // Stays busy after success too, while the analysis screen opens
  const pending = start.isPending || start.isSuccess

  const isJobMatch = type === "JOB_MATCH"
  const cost = pricing.data ? costOf(type, pricing.data.costs) : undefined
  const credits = balance.data?.balance
  const jdLength = jobDescription.trim().length
  const jdValid = !isJobMatch || (jdLength >= JOB_DESCRIPTION.minChars && jdLength <= JOB_DESCRIPTION.maxChars)
  const titleLength = jobTitle.trim().length
  const titleValid = !isJobMatch || titleLength === 0 || titleLength >= JOB_TITLE.minChars
  const canAnalyze = accepted !== null && cost !== undefined && jdValid && titleValid && !pending

  function analyze() {
    if (!accepted || cost === undefined) return
    setProblem(null)
    if (credits !== undefined && cost > credits) {
      setProblem({
        message: `This needs ${pluralCredits(cost)} and you have ${credits}.`,
        needsCredits: true,
        resumeGone: false,
      })
      return
    }
    const input = startAnalysisSchema.safeParse({
      resumeId: accepted.id,
      type,
      ...(isJobMatch && { jobDescription, ...(titleLength > 0 && { jobTitle }) }),
    })
    if (!input.success) {
      setProblem({
        message: input.error.issues[0]?.message ?? "Check the form and try again.",
        needsCredits: false,
        resumeGone: false,
      })
      return
    }
    start.mutate(input.data, {
      onError: (error) => {
        const next = startProblem(error)
        // An expired or deleted resume can't be analyzed: clear it so the user uploads it again
        if (next.resumeGone) setAccepted(null)
        setProblem(next)
      },
    })
  }

  return (
    <KeyboardAwareScrollView
      bottomOffset={space.xl}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.content, { paddingTop: insets.top + space.xl, paddingBottom: bottomSpace }]}
    >
      <ScreenHeader eyebrow="Analyze" title="Check a resume" description="Three steps, about a minute." />

      <Step index={1} title="Upload your resume">
        <ResumePicker
          accepted={accepted}
          onAccepted={(resume) => {
            setAccepted(resume)
            setProblem(null)
          }}
          onRemove={() => setAccepted(null)}
        />
      </Step>

      <Step index={2} title="Choose an analysis" disabled={!accepted}>
        <View style={styles.options} accessibilityRole="radiogroup">
          {ANALYSIS_TYPES.map((option) => (
            <TypeOption
              key={option}
              type={option}
              cost={pricing.data ? costOf(option, pricing.data.costs) : undefined}
              selected={type === option}
              disabled={!accepted || pending}
              onSelect={() => setType(option)}
            />
          ))}
        </View>

        {isJobMatch && accepted && (
          <View style={styles.fields}>
            <TextField
              label="Job title"
              labelNote="(optional)"
              value={jobTitle}
              onChangeText={setJobTitle}
              maxLength={JOB_TITLE.maxChars}
              placeholder="For example, Frontend Developer"
              autoCapitalize="words"
              returnKeyType="next"
              error={titleValid ? null : `At least ${JOB_TITLE.minChars} characters, or leave it empty.`}
            />
            <TextField
              label="Job description"
              hint="Copy it from the job post you're applying to (LinkedIn, Naukri, the company's careers page). Requirements and responsibilities matter most."
              value={jobDescription}
              onChangeText={setJobDescription}
              maxLength={JOB_DESCRIPTION.maxChars}
              placeholder="Paste the full job description."
              multiline
              footer={
                <View style={styles.count}>
                  <Text variant="label" tone="mutedForeground">
                    {jdLength < JOB_DESCRIPTION.minChars
                      ? `At least ${JOB_DESCRIPTION.minChars} characters`
                      : "Looks good"}
                  </Text>
                  <Text variant="label" tone="mutedForeground">
                    {jobDescription.length}/{JOB_DESCRIPTION.maxChars}
                  </Text>
                </View>
              }
            />
          </View>
        )}
      </Step>

      <Step index={3} title="Confirm" disabled={!accepted}>
        <Card style={styles.confirm}>
          <Text>
            This will use <Text style={styles.mono}>{cost === undefined ? "…" : pluralCredits(cost)}</Text>.{" "}
            {credits !== undefined && cost !== undefined && (
              <Text tone="mutedForeground">
                Balance after: <Text style={styles.mono}>{Math.max(0, credits - cost)}</Text>
              </Text>
            )}
          </Text>
          <Button
            label="Analyze"
            icon={<Sparkles size={19} color={colors.primaryForeground} />}
            loading={pending}
            disabled={!canAnalyze}
            onPress={analyze}
          />
          {problem && (
            <View style={styles.problem} accessibilityRole="alert">
              <Text variant="small" tone="destructive">
                {problem.message}
              </Text>
              {problem.needsCredits && (
                <Button
                  variant="outline"
                  label="Buy credits on the website"
                  onPress={() => void WebBrowser.openBrowserAsync(`${webURL}/credits`)}
                />
              )}
            </View>
          )}
        </Card>
      </Step>
    </KeyboardAwareScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.xl, gap: space.xxl },
  flex: { flex: 1 },
  step: { gap: space.lg },
  disabled: { opacity: 0.5 },
  stepHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  stepNumber: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumberText: { letterSpacing: 0 },
  options: { gap: space.md },
  option: { borderWidth: 1.5, borderRadius: radius.xxl, padding: space.lg, gap: space.sm },
  optionHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  fields: { gap: space.xl, marginTop: space.sm },
  count: { flexDirection: "row", justifyContent: "space-between" },
  confirm: { gap: space.lg },
  mono: { fontFamily: fonts.monoSemiBold },
  problem: { gap: space.md },
})
