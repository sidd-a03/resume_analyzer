import { useQuery } from "@tanstack/react-query"
import { router, useLocalSearchParams } from "expo-router"
import * as WebBrowser from "expo-web-browser"
import { Check, ChevronLeft, CircleAlert, LockOpen, RotateCcw } from "lucide-react-native"
import { PressableScale } from "pressto"
import { useState } from "react"
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { FullReportView, PreviewReportView } from "@/components/analysis/report"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Text } from "@/components/ui/text"
import { startProblem, useStartAnalysis, type StartProblem } from "@/hooks/use-start-analysis"
import {
  analysisTypes,
  costOf,
  failureMessages,
  isStalled,
  pluralCredits,
  progressMessages,
  type Analysis,
} from "@/lib/analysis"
import { webURL } from "@/lib/config"
import { analysisQuery, balanceQuery, pricingQuery } from "@/lib/queries"
import { radius, space, useTheme } from "@/theme"

/** Queued or running: the three steps with live progress. analysisQuery polls until it finishes. */
function Progress({
  analysis,
  stalled,
  onCheck,
  checking,
}: {
  analysis: Analysis
  stalled: boolean
  onCheck: () => void
  checking: boolean
}) {
  const { colors } = useTheme()
  const current = analysis.status === "QUEUED" ? -1 : analysis.progressStep

  return (
    <Card style={styles.progress}>
      <View style={styles.gapXs} accessibilityLiveRegion="polite">
        <Text variant="heading">
          {stalled
            ? "This is taking longer than usual"
            : analysis.status === "QUEUED"
              ? "Waiting for a free worker…"
              : progressMessages[analysis.progressStep]}
        </Text>
        <Text variant="small" tone="mutedForeground">
          {stalled
            ? "It's still in the queue and will finish on its own. If it fails, any credits spent are refunded."
            : "This usually takes under a minute. You can leave this screen."}
        </Text>
      </View>

      <View style={styles.steps}>
        {progressMessages.map((message, index) => {
          const done = index < current
          const active = index === current && !stalled
          return (
            <View key={message} style={styles.stepRow}>
              <View
                style={[
                  styles.stepDot,
                  { borderColor: done ? colors.success : colors.border },
                  done && { backgroundColor: colors.muted },
                ]}
              >
                {done ? (
                  <Check size={14} color={colors.success} />
                ) : active ? (
                  <ActivityIndicator size={12} color={colors.foreground} />
                ) : null}
              </View>
              <Text variant="small" tone={index > current ? "mutedForeground" : "foreground"}>
                {message}
              </Text>
            </View>
          )
        })}
      </View>

      {stalled && (
        <Button
          variant="outline"
          label="Check again"
          icon={<RotateCcw size={18} color={colors.foreground} />}
          loading={checking}
          onPress={onCheck}
        />
      )}
    </Card>
  )
}

function Failed({ analysis }: { analysis: Analysis }) {
  const { colors } = useTheme()
  return (
    <Card style={styles.progress}>
      <View style={styles.failedHead}>
        <CircleAlert size={20} color={colors.destructive} />
        <Text variant="heading">This analysis failed</Text>
      </View>
      <Text tone="mutedForeground">{failureMessages[analysis.error ?? ""] ?? failureMessages.default}</Text>
      {analysis.refunded && analysis.creditsSpent > 0 && (
        <Text variant="small" tone="success">
          {pluralCredits(analysis.creditsSpent)} returned to your balance.
        </Text>
      )}
      <Button label="Try again" onPress={() => router.navigate("/analyze")} />
    </Card>
  )
}

/** "Unlock full analysis" on a preview: starts a full analysis of the same resume. */
function UnlockButton({ resumeId }: { resumeId: string }) {
  const { colors } = useTheme()
  const balance = useQuery(balanceQuery)
  const pricing = useQuery(pricingQuery)
  const start = useStartAnalysis()
  const [problem, setProblem] = useState<StartProblem | null>(null)
  const cost = pricing.data ? costOf("FULL", pricing.data.costs) : undefined
  const credits = balance.data?.balance

  function unlock() {
    if (cost === undefined) return
    if (credits !== undefined && cost > credits) {
      setProblem({
        message: `This needs ${pluralCredits(cost)} and you have ${credits}.`,
        needsCredits: true,
        resumeGone: false,
      })
      return
    }
    setProblem(null)
    start.mutate({ resumeId, type: "FULL" }, { onError: (error) => setProblem(startProblem(error)) })
  }

  return (
    <View style={styles.gapMd}>
      <Button
        label={`Unlock full analysis${cost !== undefined ? ` (${pluralCredits(cost)})` : ""}`}
        icon={<LockOpen size={18} color={colors.primaryForeground} />}
        loading={start.isPending || start.isSuccess}
        disabled={cost === undefined}
        onPress={unlock}
      />
      {problem && (
        <>
          <Text variant="small" tone="destructive" accessibilityRole="alert">
            {problem.message}
          </Text>
          {problem.needsCredits && (
            <Button
              variant="outline"
              label="Buy credits on the website"
              onPress={() => void WebBrowser.openBrowserAsync(`${webURL}/credits`)}
            />
          )}
        </>
      )}
    </View>
  )
}

/** One analysis: progress while it runs, then the report (or why it failed). Opened after Analyze or from a list. */
export default function AnalysisScreen() {
  const { id, reused } = useLocalSearchParams<{ id: string; reused?: string }>()
  const insets = useSafeAreaInsets()
  const { colors } = useTheme()
  const query = useQuery(analysisQuery(id))
  const analysis = query.data
  const stalled = analysis ? isStalled(analysis, query.dataUpdatedAt) : false

  return (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.xxl },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching && analysis?.status === "SUCCEEDED"}
          onRefresh={() => void query.refetch()}
          tintColor={colors.mutedForeground}
        />
      }
    >
      <PressableScale
        onPress={() => (router.canGoBack() ? router.back() : router.navigate("/"))}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={10}
        style={[styles.back, { borderColor: colors.border, backgroundColor: colors.card }]}
      >
        <ChevronLeft size={20} color={colors.foreground} />
      </PressableScale>

      {analysis && (
        <View style={styles.header}>
          <Text variant="label" tone="mutedForeground">
            {analysisTypes[analysis.type].label}
            {analysis.jobTitle ? ` · ${analysis.jobTitle}` : ""}
          </Text>
          <Text variant="title" numberOfLines={2}>
            {analysis.fileName}
          </Text>
        </View>
      )}

      {reused === "1" && (
        <View style={[styles.note, { borderColor: colors.border, backgroundColor: colors.muted }]}>
          <Text variant="small" tone="mutedForeground">
            You already had this analysis, so it was free.
          </Text>
        </View>
      )}

      {query.isPending ? (
        <ActivityIndicator style={styles.loading} color={colors.mutedForeground} />
      ) : query.isError || !analysis ? (
        <Card style={styles.progress}>
          <Text tone="destructive">Couldn&apos;t load this analysis.</Text>
          <Button variant="outline" label="Try again" onPress={() => void query.refetch()} />
        </Card>
      ) : analysis.status === "FAILED" ? (
        <Failed analysis={analysis} />
      ) : analysis.status !== "SUCCEEDED" || !analysis.report ? (
        <Progress
          analysis={analysis}
          stalled={stalled}
          onCheck={() => void query.refetch()}
          checking={query.isFetching}
        />
      ) : analysis.report.kind === "full" ? (
        <FullReportView report={analysis.report} />
      ) : (
        <PreviewReportView report={analysis.report} unlock={<UnlockButton resumeId={analysis.resumeId} />} />
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.xl, gap: space.xl },
  gapXs: { gap: space.xs },
  gapMd: { gap: space.md },
  back: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  header: { gap: space.sm },
  note: { borderWidth: 1, borderStyle: "dashed", borderRadius: radius.xl, padding: space.md },
  loading: { marginTop: space.xxl },
  progress: { gap: space.lg },
  steps: { gap: space.md },
  stepRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  failedHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
})
