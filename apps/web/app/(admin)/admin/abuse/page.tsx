import type { Metadata } from "next"
import Link from "next/link"
import { Suspense } from "react"

import { EmptyState } from "@/components/shared/empty-state"
import { PageHeader } from "@/components/shared/page-header"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { listAbuseSignals } from "@/lib/admin"
import { formatDateTime } from "@/lib/format"
import { requireAdmin } from "@/lib/session"
import { cn, first } from "@/lib/utils"
import { ABUSE_KINDS, type AbuseKind } from "@repo/validation"

export const metadata: Metadata = { title: "Abuse review" }

const kinds: Record<AbuseKind, { label: string; hint: string }> = {
  ip: { label: "Network", hint: "Claimed the welcome credit from the same network" },
  device: { label: "Device", hint: "Claimed the welcome credit from the same browser or phone" },
  resume: { label: "Same resume", hint: "Uploaded the exact same PDF" },
}

async function AbuseContent({ searchParams }: { searchParams: PageProps<"/admin/abuse">["searchParams"] }) {
  // 404s for non-admins. The API checks the role too; this is only the UI.
  const [, params] = await Promise.all([requireAdmin(), searchParams])

  const kindParam = first(params.kind)
  const kind = ABUSE_KINDS.find((k) => k === kindParam)
  const signals = await listAbuseSignals(kind)

  return (
    <>
      <nav aria-label="Filter by kind" className="flex flex-wrap gap-2">
        {[undefined, ...ABUSE_KINDS].map((k) => (
          <Link
            key={k ?? "all"}
            href={k ? `/admin/abuse?kind=${k}` : "/admin/abuse"}
            aria-current={k === kind ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1 text-sm transition-colors hover:border-foreground/30",
              k === kind ? "border-foreground bg-foreground text-background" : "bg-card text-muted-foreground",
            )}
          >
            {k ? kinds[k].label : "All"}
          </Link>
        ))}
      </nav>

      {signals.length === 0 ? (
        <EmptyState className="mt-4" title="Nothing to review" description="No accounts share a network, device or resume." />
      ) : (
        <div className="mt-4 overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="pl-5">Kind</TableHead>
                <TableHead>Fingerprint</TableHead>
                <TableHead className="text-right">Accounts</TableHead>
                <TableHead>Users</TableHead>
                <TableHead className="pr-5">Last seen</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {signals.map((signal) => (
                <TableRow key={signal.id}>
                  <TableCell className="pl-5" title={kinds[signal.kind].hint}>
                    {kinds[signal.kind].label}
                  </TableCell>
                  <TableCell className="font-mono text-xs" title="Start of a one-way hash, not the real value">
                    {signal.value}…
                  </TableCell>
                  <TableCell className="text-right font-mono font-semibold">{signal.count}</TableCell>
                  <TableCell>
                    <ul className="flex flex-col gap-0.5 text-sm">
                      {signal.users.map((u) => (
                        <li key={u.id}>
                          <Link href={`/admin/users/${u.id}`} className="text-foreground underline-offset-4 hover:underline">
                            {u.email}
                          </Link>{" "}
                          <span className="font-mono text-xs text-muted-foreground">{u.id}</span>
                        </li>
                      ))}
                    </ul>
                  </TableCell>
                  <TableCell className="pr-5 text-muted-foreground">{formatDateTime(signal.lastSeenAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  )
}

export default function AbusePage({ searchParams }: PageProps<"/admin/abuse">) {
  return (
    <div className="container-app">
      <PageHeader title="Abuse review" description="Accounts that share a network, a device or the same resume. Shared Wi-Fi is normal; look for groups that also claimed credits." />
      <div className="mt-8">
        <Suspense fallback={<div className="h-72 animate-pulse rounded-xl border bg-card" aria-hidden="true" />}>
          <AbuseContent searchParams={searchParams} />
        </Suspense>
      </div>
    </div>
  )
}
