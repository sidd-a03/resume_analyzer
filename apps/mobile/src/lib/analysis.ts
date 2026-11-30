import type { AnalysisCosts, AnalysisStatusName, AnalysisTypeName } from "@repo/validation"

export type Severity = "high" | "medium" | "low"

export type ReportIssue = { title: string; detail: string; severity: Severity }

export type SectionFeedback = {
  name: string
  status: "Strong" | "Good" | "Needs work"
  feedback: string
  suggestions: string[]
}

export type JobMatch = { jobTitle: string; match: number; missing: string[]; suggestions: string[] }

export type FullReport = {
  kind: "full"
  quick?: boolean
  creditsReturned?: number
  score: number
  scoreLabel: string
  issues: ReportIssue[]
  sections: SectionFeedback[]
  keywords: { found: string[]; missing: string[] }
  rewrites: { before: string; after: string }[]
  jobMatch: JobMatch | null
}

export type PreviewReport = {
  kind: "preview"
  score: number
  scoreLabel: string
  issues: ReportIssue[]
  locked: { issues: number; sections: number; rewrites: number; keywords: number }
}

export type Analysis = {
  id: string
  resumeId: string
  fileName: string
  type: AnalysisTypeName
  status: AnalysisStatusName
  score: number | null
  createdAt: string
  /** 0-2 while running: reading, checking sections, writing suggestions */
  progressStep: number
  refunded: boolean
  /** Why it failed, e.g. "AI_UNAVAILABLE" (see failureMessages); null unless it failed */
  error: string | null
  jobTitle: string | null
  creditsSpent: number
  report: FullReport | PreviewReport | null
}

export type StartedAnalysis = Pick<Analysis, "id" | "resumeId" | "type" | "status" | "creditsSpent" | "createdAt"> & {
  reused: boolean
}

export type UploadedResume = {
  id: string
  fileName: string
  sizeBytes: number
  pages: number
  expiresAt: string
  createdAt: string
}

export const analysisTypes: Record<AnalysisTypeName, { label: string; description: string }> = {
  PREVIEW: { label: "Free preview", description: "Score and top 3 issues." },
  FULL: { label: "Full analysis", description: "Every issue, section feedback, keyword gaps and bullet rewrites." },
  JOB_MATCH: {
    label: "Full + job match",
    description: "Everything in full, plus how well you fit a job description you paste.",
  },
}

export const progressMessages = ["Reading your resume…", "Checking sections…", "Writing suggestions…"] as const

export const failureMessages: Record<string, string> = {
  TEXT_EXPIRED: "We no longer keep the text of this resume. Upload it again to analyze it.",
  AI_NOT_CONFIGURED: "Analyses are switched off right now. Try again later.",
  AI_UNAVAILABLE: "Our AI provider didn't respond. It's usually back within minutes, so try again shortly.",
  default: "Something went wrong while reading your resume.",
}

export const pluralCredits = (n: number) => `${n} credit${Math.abs(n) === 1 ? "" : "s"}`

export function costOf(type: AnalysisTypeName, costs: AnalysisCosts) {
  if (type === "FULL") return costs.fullAnalysis
  if (type === "JOB_MATCH") return costs.jobMatch
  return 0
}

export const isFinished = (status: AnalysisStatusName) => status === "SUCCEEDED" || status === "FAILED"

/** How often a running analysis is checked: every 2 s for the first 30 s, then every 5 s; give up after 15 min */
export const ANALYSIS_POLL = { fastMs: 2_000, slowMs: 5_000, fastForMs: 30_000, giveUpAfterMs: 15 * 60_000 } as const

const ageAt = (analysis: Pick<Analysis, "createdAt">, at: number) => at - Date.parse(analysis.createdAt)

export const isStalled = (analysis: Pick<Analysis, "status" | "createdAt">, at: number) =>
  !isFinished(analysis.status) && ageAt(analysis, at) > ANALYSIS_POLL.giveUpAfterMs

export function pollInterval(analysis: Pick<Analysis, "status" | "createdAt">, at: number) {
  if (isFinished(analysis.status) || isStalled(analysis, at)) return false
  return ageAt(analysis, at) < ANALYSIS_POLL.fastForMs ? ANALYSIS_POLL.fastMs : ANALYSIS_POLL.slowMs
}
