import { ChevronDown, Lock, Target, Zap } from "lucide-react-native"
import { PressableScale } from "pressto"
import { useState, type ReactNode } from "react"
import { StyleSheet, View } from "react-native"

import { Card } from "@/components/ui/card"
import { ScoreRing } from "@/components/ui/score-ring"
import { Text } from "@/components/ui/text"
import type { FullReport, JobMatch, PreviewReport, ReportIssue, SectionFeedback, Severity } from "@/lib/analysis"
import { fonts, radius, space, useTheme, type Colors } from "@/theme"

/**
 * The finished report, as on the web (apps/web/components/analysis/analysis-report.tsx), stacked into one column.
 * Every list here is short and fixed (a handful of issues, sections, rewrites), so plain maps are fine.
 */

function Panel({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <Card style={styles.panel}>
      <View style={styles.panelHead}>
        <Text variant="heading">{title}</Text>
        {description && (
          <Text variant="small" tone="mutedForeground">
            {description}
          </Text>
        )}
      </View>
      {children}
    </Card>
  )
}

function ScoreCard({ score, label, issueCount }: { score: number; label: string; issueCount: number }) {
  return (
    <Card style={styles.score}>
      <ScoreRing score={score} />
      <View style={styles.scoreText}>
        <Text variant="label" tone="mutedForeground">
          Your score
        </Text>
        <Text variant="title" style={styles.center}>
          {label}
        </Text>
        <Text variant="small" tone="mutedForeground" style={styles.center}>
          {issueCount} {issueCount === 1 ? "thing" : "things"} to fix, most important first.
        </Text>
      </View>
    </Card>
  )
}

const severityTone: Record<Severity, keyof Colors> = { high: "destructive", medium: "warning", low: "mutedForeground" }

function SeverityBadge({ severity }: { severity: Severity }) {
  const { colors } = useTheme()
  const tone = severityTone[severity]
  return (
    <View style={[styles.badge, { borderColor: colors[tone] }]}>
      <Text variant="label" tone={tone} style={styles.badgeText}>
        {severity}
      </Text>
    </View>
  )
}

function IssueList({ issues }: { issues: ReportIssue[] }) {
  const { colors } = useTheme()
  return (
    <View>
      {issues.map((issue, index) => (
        <View key={issue.title} style={[styles.issue, index > 0 && [styles.dashed, { borderColor: colors.border }]]}>
          <Text variant="label" tone="mutedForeground" style={styles.issueNumber}>
            {String(index + 1).padStart(2, "0")}
          </Text>
          <View style={styles.flex}>
            <View style={styles.issueHead}>
              <Text variant="bodyMedium" style={styles.flex}>
                {issue.title}
              </Text>
              <SeverityBadge severity={issue.severity} />
            </View>
            <Text variant="small" tone="mutedForeground">
              {issue.detail}
            </Text>
          </View>
        </View>
      ))}
    </View>
  )
}

function Bullets({ items }: { items: string[] }) {
  const { colors } = useTheme()
  return (
    <View style={styles.bullets}>
      {items.map((item) => (
        <View key={item} style={styles.bullet}>
          <View style={[styles.dot, { backgroundColor: colors.pen }]} />
          <Text variant="small" tone="mutedForeground" style={styles.flex}>
            {item}
          </Text>
        </View>
      ))}
    </View>
  )
}

const sectionTone: Record<SectionFeedback["status"], keyof Colors> = {
  Strong: "success",
  Good: "foreground",
  "Needs work": "warning",
}

function SectionRow({ section, first }: { section: SectionFeedback; first: boolean }) {
  const { colors } = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <View style={!first && [styles.divider, { borderColor: colors.border }]}>
      <PressableScale
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${section.name}, ${section.status}`}
        style={styles.sectionHead}
      >
        <Text variant="bodyMedium" style={styles.flex}>
          {section.name}
        </Text>
        <Text variant="label" tone={sectionTone[section.status]}>
          {section.status}
        </Text>
        <ChevronDown size={18} color={colors.mutedForeground} style={open ? styles.flipped : undefined} />
      </PressableScale>
      {open && (
        <View style={styles.sectionBody}>
          <Text variant="small" tone="mutedForeground">
            {section.feedback}
          </Text>
          {section.suggestions.length > 0 && <Bullets items={section.suggestions} />}
        </View>
      )}
    </View>
  )
}

function Chip({ keyword, found }: { keyword: string; found: boolean }) {
  const { colors } = useTheme()
  return (
    <View
      style={[
        styles.chip,
        found
          ? { backgroundColor: colors.muted, borderColor: colors.border }
          : { borderColor: colors.pen, borderStyle: "dashed" },
      ]}
    >
      <Text variant="small" tone={found ? "foreground" : "pen"}>
        {found ? keyword : `+ ${keyword}`}
      </Text>
    </View>
  )
}

function JobMatchPanel({ jobMatch }: { jobMatch: JobMatch }) {
  const { colors } = useTheme()
  return (
    <Panel title="Job match" description={jobMatch.jobTitle}>
      <View style={styles.match}>
        <ScoreRing score={jobMatch.match} size={96} strokeWidth={8} />
        <View style={styles.matchLabel}>
          <Target size={14} color={colors.mutedForeground} />
          <Text variant="small" tone="mutedForeground">
            match
          </Text>
        </View>
      </View>
      <Text variant="bodyMedium">Skills the job asks for that you don&apos;t mention</Text>
      <View style={styles.chips}>
        {jobMatch.missing.map((k) => (
          <Chip key={k} keyword={k} found={false} />
        ))}
      </View>
      <Text variant="bodyMedium">Tailored suggestions</Text>
      <Bullets items={jobMatch.suggestions} />
    </Panel>
  )
}

function Rewrite({ before, after }: { before: string; after: string }) {
  const { colors } = useTheme()
  return (
    <View style={styles.rewrite}>
      <View style={[styles.rewriteBox, { borderColor: colors.border }]}>
        <Text variant="label" tone="mutedForeground">
          Before
        </Text>
        <Text variant="small" tone="mutedForeground" style={styles.struck}>
          {before}
        </Text>
      </View>
      <View style={[styles.rewriteBox, { borderColor: colors.success, backgroundColor: colors.card }]}>
        <Text variant="label" tone="success">
          After
        </Text>
        <Text variant="small" selectable>
          {after}
        </Text>
      </View>
    </View>
  )
}

export function FullReportView({ report }: { report: FullReport }) {
  const { colors } = useTheme()
  return (
    <View style={styles.stack}>
      <ScoreCard score={report.score} label={report.scoreLabel} issueCount={report.issues.length} />

      {report.quick && (
        <View
          style={[styles.note, { borderColor: colors.border, backgroundColor: colors.muted }]}
          accessibilityRole="text"
        >
          <Zap size={16} color={colors.mutedForeground} />
          <Text variant="small" tone="mutedForeground" style={styles.flex}>
            <Text variant="small">Quick review. </Text>
            Our main reviewer was busy, so a lighter one wrote this report. It may catch fewer issues than usual.
            {!!report.creditsReturned &&
              ` We've returned ${report.creditsReturned} ${report.creditsReturned === 1 ? "credit" : "credits"} to your balance.`}
          </Text>
        </View>
      )}

      <Panel title="Top issues">
        <IssueList issues={report.issues} />
      </Panel>

      {report.jobMatch && <JobMatchPanel jobMatch={report.jobMatch} />}

      <Panel title="Section feedback">
        <View>
          {report.sections.map((section, i) => (
            <SectionRow key={section.name} section={section} first={i === 0} />
          ))}
        </View>
      </Panel>

      <Panel title="Keyword gaps" description="Found in your resume vs. common for your target role.">
        <View style={styles.chips}>
          {report.keywords.found.map((k) => (
            <Chip key={k} keyword={k} found />
          ))}
          {report.keywords.missing.map((k) => (
            <Chip key={k} keyword={k} found={false} />
          ))}
        </View>
      </Panel>

      <Panel title="Bullet rewrites" description="Long-press to copy the ones you like, then adjust the numbers.">
        <View style={styles.rewrites}>
          {report.rewrites.map((r) => (
            <Rewrite key={r.before} before={r.before} after={r.after} />
          ))}
        </View>
      </Panel>
    </View>
  )
}

/** Blurred-looking stand-in for a locked part. The real content was never sent, so this is decoration only. */
function LockedCard({ title, count, unit }: { title: string; count: number; unit: string }) {
  const { colors } = useTheme()
  return (
    <Card style={styles.locked}>
      <View style={[styles.lockIcon, { borderColor: colors.border, backgroundColor: colors.background }]}>
        <Lock size={16} color={colors.foreground} />
      </View>
      <View style={styles.flex}>
        <Text variant="bodyMedium">{title}</Text>
        <Text variant="small" tone="mutedForeground">
          {count} {unit} locked
        </Text>
      </View>
    </Card>
  )
}

export function PreviewReportView({ report, unlock }: { report: PreviewReport; unlock: ReactNode }) {
  const { colors } = useTheme()
  const { locked } = report
  const totalLocked = locked.issues + locked.sections + locked.rewrites

  return (
    <View style={styles.stack}>
      <ScoreCard score={report.score} label={report.scoreLabel} issueCount={report.issues.length + locked.issues} />
      <Panel title="Top 3 issues">
        <IssueList issues={report.issues} />
      </Panel>

      <View style={[styles.unlock, { borderColor: colors.border }]}>
        <Text variant="heading">{totalLocked} more suggestions</Text>
        <Text variant="small" tone="mutedForeground">
          Unlock the full analysis for every issue, section-by-section feedback, keyword gaps and rewritten bullets.
        </Text>
        {unlock}
      </View>

      <LockedCard title="More issues" count={locked.issues} unit="issues" />
      <LockedCard title="Section feedback" count={locked.sections} unit="sections" />
      <LockedCard title="Keyword gaps" count={locked.keywords} unit="keywords" />
      <LockedCard title="Bullet rewrites" count={locked.rewrites} unit="rewrites" />
    </View>
  )
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  flex: { flex: 1 },
  center: { textAlign: "center" },
  panel: { gap: space.lg },
  panelHead: { gap: space.xs },
  score: { alignItems: "center", gap: space.lg },
  scoreText: { alignItems: "center", gap: space.xs },
  badge: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.sm, paddingVertical: 2 },
  badgeText: { fontSize: 10 },
  issue: { flexDirection: "row", gap: space.md, paddingVertical: space.md },
  dashed: { borderTopWidth: 1, borderStyle: "dashed" },
  issueNumber: { paddingTop: 3 },
  issueHead: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, marginBottom: space.xs },
  bullets: { gap: space.sm },
  bullet: { flexDirection: "row", gap: space.md, alignItems: "flex-start" },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md },
  flipped: { transform: [{ rotate: "180deg" }] },
  sectionBody: { gap: space.md, paddingBottom: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.xs },
  match: { alignItems: "center", gap: space.sm },
  matchLabel: { flexDirection: "row", alignItems: "center", gap: space.xs },
  rewrites: { gap: space.xl },
  rewrite: { gap: space.sm },
  rewriteBox: { borderWidth: 1, borderRadius: radius.xl, padding: space.md, gap: space.xs },
  struck: { textDecorationLine: "line-through" },
  note: {
    flexDirection: "row",
    gap: space.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderRadius: radius.xl,
    padding: space.lg,
  },
  unlock: { borderWidth: 2, borderStyle: "dashed", borderRadius: radius.xxl, padding: space.xl, gap: space.md },
  locked: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.lg },
  lockIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  mono: { fontFamily: fonts.mono },
})
