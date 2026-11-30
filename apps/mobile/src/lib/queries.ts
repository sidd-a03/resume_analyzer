import type { AnalysisStatusName, AnalysisTypeName, PublicPricing } from "@repo/validation"
import { infiniteQueryOptions, QueryClient, queryOptions } from "@tanstack/react-query"

import { ANALYSIS_POLL, isFinished, pollInterval, type Analysis } from "@/lib/analysis"
import { apiFetch, ApiError } from "@/lib/api"


const isFinalError = (error: unknown) => error instanceof ApiError && error.status >= 400 && error.status < 500

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failures, error) => !(error instanceof ApiError && error.status < 500) && failures < 2,
    },
  },
})

export type Balance = { balance: number; welcomeClaimed: boolean }

export type AnalysisListItem = {
  id: string
  resumeId: string
  fileName: string
  type: AnalysisTypeName
  status: AnalysisStatusName
  score: number | null
  createdAt: string
}

type HistoryPage = { items: AnalysisListItem[]; total: number; page: number; pageSize: number }

export const balanceQuery = queryOptions({
  queryKey: ["credits", "balance"],
  queryFn: () => apiFetch<Balance>("/credits"),
})

const hasRunning = (items: AnalysisListItem[]) => items.some((item) => !isFinished(item.status))

export const recentAnalysesQuery = queryOptions({
  queryKey: ["analyses", "recent"],
  queryFn: () => apiFetch<HistoryPage>("/analyses?page=1&pageSize=5").then((page) => page.items),
  refetchInterval: (query) => (query.state.data && hasRunning(query.state.data) ? ANALYSIS_POLL.slowMs : false),
})

const HISTORY_PAGE_SIZE = 20

export const historyQuery = infiniteQueryOptions({
  queryKey: ["analyses", "history"],
  queryFn: ({ pageParam }) => apiFetch<HistoryPage>(`/analyses?page=${pageParam}&pageSize=${HISTORY_PAGE_SIZE}`),
  initialPageParam: 1,
  getNextPageParam: (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined),
  refetchInterval: (query) =>
    query.state.data?.pages.some((page) => hasRunning(page.items)) ? ANALYSIS_POLL.slowMs : false,
})

/** Credit prices per analysis type. Public and rarely changed. */
export const pricingQuery = queryOptions({
  queryKey: ["pricing"],
  queryFn: () => apiFetch<PublicPricing>("/pricing"),
  staleTime: 5 * 60_000,
})

/** One analysis. Polls while it runs (see ANALYSIS_POLL), stops once it succeeds, fails or stalls. */
export const analysisQuery = (id: string) =>
  queryOptions({
    queryKey: ["analyses", id],
    queryFn: () => apiFetch<Analysis>(`/analyses/${id}`),
    staleTime: ANALYSIS_POLL.fastMs,
    retry: (failures, error) => !isFinalError(error) && failures < 3,
    refetchInterval: (query) => {
      const { data, dataUpdatedAt, error } = query.state
      if (!data || isFinalError(error)) return false
      return pollInterval(data, dataUpdatedAt)
    },
  })
