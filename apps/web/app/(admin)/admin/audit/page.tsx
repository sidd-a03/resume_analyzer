import type { Metadata } from "next"
import { Suspense } from "react"

import { AuditTable } from "@/components/admin/audit-table"
import { PageHeader } from "@/components/shared/page-header"
import { listAuditLog } from "@/lib/admin"
import { requireAdmin } from "@/lib/session"

export const metadata: Metadata = { title: "Audit log" }

async function AuditContent() {
  const [, entries] = await Promise.all([requireAdmin(), listAuditLog()])
  return <AuditTable entries={entries} />
}

export default function AdminAuditPage() {
  return (
    <div className="container-app">
      <PageHeader title="Audit log" description="Who did what in the admin panel: the newest 500 actions." />
      <div className="mt-8">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-xl border bg-card" aria-hidden="true" />}>
          <AuditContent />
        </Suspense>
      </div>
    </div>
  )
}
