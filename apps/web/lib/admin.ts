import { ADMIN_PAGE_SIZE, ADMIN_STATS_LIMIT } from "@/constants/admin"
import { apiFetch } from "@/lib/api"
import { authFetch } from "@/lib/session"
import type {
  AbuseSignal,
  AdminAnalysis,
  AdminLedgerEntry,
  AdminUser,
  AnalysisStatus,
  AnalysisType,
  AuditAction,
  AuditEntry,
  LedgerReason,
} from "@/lib/types"
import type { Role } from "@repo/permission"
import type { AbuseKind, AdminPricing } from "@repo/validation"

type UserList = { users: AdminUser[]; total: number }

/** One page of users from better-auth's admin plugin, already filtered and sorted by the API. */
export async function listUsers({ search, role, page }: { search?: string; role?: Role; page: number }) {
  const query = new URLSearchParams({
    limit: String(ADMIN_PAGE_SIZE),
    offset: String((page - 1) * ADMIN_PAGE_SIZE),
    sortBy: "createdAt",
    sortDirection: "desc",
  })
  if (search) {
    query.set("searchValue", search)
    query.set("searchField", search.includes("@") ? "email" : "name")
    query.set("searchOperator", "contains")
  }
  if (role) {
    query.set("filterField", "role")
    query.set("filterValue", role)
    query.set("filterOperator", "eq")
  }

  return (await authFetch<UserList>(`/admin/list-users?${query}`)) ?? { users: [], total: 0 }
}

/**
 * The newest users, for the overview stats and signup chart.
 * TODO: replace with a stats endpoint that counts in the database once there are more users than the limit.
 */
export async function listRecentUsers() {
  const query = new URLSearchParams({ limit: String(ADMIN_STATS_LIMIT), sortBy: "createdAt", sortDirection: "desc" })
  return (await authFetch<UserList>(`/admin/list-users?${query}`)) ?? { users: [], total: 0 }
}

export async function getUser(id: string) {
  return authFetch<AdminUser>(`/admin/get-user?${new URLSearchParams({ id })}`)
}

/** Every pack, hidden ones included, straight from the API (never the shared cache: admins must see what's stored) */
export async function getAdminPricing() {
  return apiFetch<AdminPricing>("/admin/pricing")
}

// The API sends Prisma's enum values (FULL, GRANT, USER_SET_ROLE); the web uses lowercase ones (full, grant, user.set_role)

type ApiLedgerEntry = Omit<AdminLedgerEntry, "reason"> & { reason: string }
type ApiAnalysis = Omit<AdminAnalysis, "type" | "status"> & { type: string; status: string }
type ApiAuditEntry = Omit<AuditEntry, "action" | "target"> & { action: string; target: string | null }

const toLedgerEntry = (e: ApiLedgerEntry): AdminLedgerEntry => ({ ...e, reason: e.reason.toLowerCase() as LedgerReason })
const toAnalysis = (a: ApiAnalysis): AdminAnalysis => ({
  ...a,
  type: a.type.toLowerCase() as AnalysisType,
  status: a.status.toLowerCase() as AnalysisStatus,
})
const toAuditEntry = (e: ApiAuditEntry): AuditEntry => ({
  ...e,
  // USER_SET_ROLE -> user.set_role: the first underscore separates the area from the action
  action: e.action.toLowerCase().replace("_", ".") as AuditAction,
  target: e.target ?? "-",
})

/** A user's balance with their newest ledger entries and analyses (null if the API refused or doesn't know them) */
export async function getUserOverview(id: string) {
  const data = await apiFetch<{ balance: number; ledger: ApiLedgerEntry[]; analyses: ApiAnalysis[] }>(
    `/admin/users/${encodeURIComponent(id)}`,
  )
  return data && { balance: data.balance, ledger: data.ledger.map(toLedgerEntry), analyses: data.analyses.map(toAnalysis) }
}

export async function listAuditLog() {
  return ((await apiFetch<ApiAuditEntry[]>("/admin/audit")) ?? []).map(toAuditEntry)
}

export async function listAbuseSignals(kind?: AbuseKind) {
  return (await apiFetch<AbuseSignal[]>(`/admin/abuse${kind ? `?kind=${kind}` : ""}`)) ?? []
}

export async function getAdminStats() {
  return apiFetch<{ analysesThisMonth: number; abuseSignals: number }>("/admin/stats")
}
