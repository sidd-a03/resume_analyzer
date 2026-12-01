import type { StartAnalysisInput } from "@repo/validation"
import { useMutation } from "@tanstack/react-query"
import { router, useFocusEffect } from "expo-router"
import { useCallback } from "react"

import type { StartedAnalysis } from "@/lib/analysis"
import { apiFetch, ApiError } from "@/lib/api"
import { registerForPush } from "@/lib/push"
import { queryClient } from "@/lib/queries"

export type StartProblem = {
  message: string
  /** 402: show a way to buy credits */
  needsCredits: boolean
  /** 404 / 410: the resume expired or was deleted, so it has to be uploaded again */
  resumeGone: boolean
}

/** The API's answer as something the user can act on. Its messages are written for people. */
export function startProblem(error: unknown): StartProblem {
  if (!(error instanceof ApiError))
    return { message: "Something went wrong. Try again.", needsCredits: false, resumeGone: false }
  return {
    message: error.status === 401 ? "Your session expired. Sign in again to continue." : error.message,
    needsCredits: error.status === 402,
    resumeGone: error.status === 404 || error.status === 410,
  }
}

/**
 * Starts an analysis and opens it. The API decides the price and checks the balance; this only refreshes the
 * balance and lists and moves on. `reused` (the same resume and options were analyzed before, so it was free) is
 * passed to the analysis screen to mention.
 */
export function useStartAnalysis() {
  const mutation = useMutation({
    mutationFn: (input: StartAnalysisInput) => apiFetch<StartedAnalysis>("/analyses", { method: "POST", body: input }),
    onSuccess: (analysis) => {
      void queryClient.invalidateQueries({ queryKey: ["credits"] })
      void queryClient.invalidateQueries({ queryKey: ["analyses"] })
      router.push({ pathname: "/analysis/[id]", params: { id: analysis.id, ...(analysis.reused && { reused: "1" }) } })
      // The moment "tell me when it's ready" makes sense: ask for notification permission (once; Android remembers)
      void registerForPush({ prompt: true })
    },
    onError: (error) => {
      // Balance or price was out of date
      if (error instanceof ApiError && error.status === 402)
        void queryClient.invalidateQueries({ queryKey: ["credits"] })
    },
  })

  // Callers stay busy after success, while the analysis screen opens. This screen stays mounted underneath it, so
  // without a reset the button would still be spinning on the way back. Reset when the screen loses focus.
  const { reset } = mutation
  useFocusEffect(useCallback(() => reset, [reset]))

  return mutation
}
