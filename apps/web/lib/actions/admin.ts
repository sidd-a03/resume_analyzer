"use server"

import { apiRequest } from "@/lib/api"
import { requireAdmin } from "@/lib/session"
import { can, type Permissions } from "@repo/permission"
import { adjustCreditsSchema, type AdjustCreditsInput } from "@repo/validation"

export type AdminActionResult = { ok: true } | { ok: false; message: string }

// Server Actions are public endpoints, so each one checks the role and the input again. The API checks both too
// and is the real gate (it also writes the audit log); these checks just fail fast with a friendly message.

async function authorize(permissions: Permissions): Promise<AdminActionResult> {
  const actor = await requireAdmin()
  return can(actor.role, permissions) ? { ok: true } : { ok: false, message: "Only superadmins can do that." }
}

/** Grant or revoke credits: the API updates the balance and writes the ledger and audit log entries together */
export async function adjustCredits(input: AdjustCreditsInput): Promise<AdminActionResult> {
  const parsed = adjustCreditsSchema.safeParse(input)
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Check the form and try again." }
  const check = await authorize({ credits: [parsed.data.direction] })
  if (!check.ok) return check

  const res = await apiRequest<{ balance: number }>("/admin/credits/adjust", { method: "POST", body: parsed.data })
  return res.ok ? { ok: true } : { ok: false, message: res.message }
}
