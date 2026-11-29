"use server"

import { refresh, updateTag } from "next/cache"
import { can } from "@repo/permission"
import {
  PACK_IDS,
  updateAnalysisCostsSchema,
  updatePackSchema,
  type AnalysisCosts,
  type PackId,
  type UpdateAnalysisCostsInput,
  type UpdatePackInput,
} from "@repo/validation"

import { apiRequest } from "@/lib/api"
import { PRICING_TAG } from "@/lib/pricing"
import { requireAdmin } from "@/lib/session"

/**
 * Expected failures come back as values: in production Next replaces a thrown error's message with a
 * generic one, and the admin needs to read the API's reason (e.g. "At least one pack has to stay on sale").
 */
export type PricingActionResult<T> = { ok: true; data: T } | { ok: false; message: string }

type SavedPack = UpdatePackInput & { id: PackId }

// Server Actions are public endpoints, so each one checks the role and the input again. The API checks
// both too and is the real gate; these actions exist so the save and the cache clear can't come apart.

async function canEditPricing() {
  const user = await requireAdmin()
  return can(user.role, { pricing: ["update"] })
}

const firstIssue = (error: { issues: { message: string }[] }) => error.issues[0]?.message ?? "Check the form and try again."

/** After the API has saved: clear the shared pricing cache, then re-render this page, in the same round trip */
function afterSave() {
  updateTag(PRICING_TAG)
  refresh()
}

export async function savePackPrice(id: PackId, input: UpdatePackInput): Promise<PricingActionResult<SavedPack>> {
  if (!(await canEditPricing())) return { ok: false, message: "Only a superadmin can change prices." }
  if (!(PACK_IDS as readonly string[]).includes(id)) return { ok: false, message: "Unknown pack." }
  const parsed = updatePackSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) }

  const res = await apiRequest<SavedPack>(`/admin/pricing/packs/${id}`, { method: "PUT", body: parsed.data })
  if (!res.ok) return { ok: false, message: res.message }
  afterSave()
  return { ok: true, data: res.data }
}

export async function saveAnalysisCosts(input: UpdateAnalysisCostsInput): Promise<PricingActionResult<AnalysisCosts>> {
  if (!(await canEditPricing())) return { ok: false, message: "Only a superadmin can change prices." }
  const parsed = updateAnalysisCostsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) }

  const res = await apiRequest<AnalysisCosts>("/admin/pricing/costs", { method: "PUT", body: parsed.data })
  if (!res.ok) return { ok: false, message: res.message }
  afterSave()
  return { ok: true, data: res.data }
}
