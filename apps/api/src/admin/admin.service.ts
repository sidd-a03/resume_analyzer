import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@repo/database';
import type { AbuseKind, AdjustCreditsData } from '@repo/validation';
import { auditEntry, type AuditActor } from '../common/audit/audit.js';
import { PrismaService } from '../common/prisma/prisma.service.js';

/** The audit log table pages and filters in the browser, so it gets the newest rows up to this many */
const LIST_LIMIT = 500;
/** Ledger entries and analyses shown on one user's page */
const RECENT_LIMIT = 20;
/** Groups per abuse kind: the busiest first */
const ABUSE_LIMIT = 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** India doesn't observe daylight saving, so "this month" is a fixed +5:30 from UTC */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

const ledgerSelect = {
    id: true,
    delta: true,
    reason: true,
    note: true,
    analysisId: true,
    createdAt: true,
    user: { select: { id: true, email: true } },
    actor: { select: { email: true } },
} satisfies Prisma.CreditTransactionSelect;

const analysisSelect = {
    id: true,
    resumeId: true,
    type: true,
    status: true,
    score: true,
    createdAt: true,
    resume: { select: { fileName: true } },
    user: { select: { id: true, email: true } },
} satisfies Prisma.AnalysisSelect;

type LedgerRow = Prisma.CreditTransactionGetPayload<{ select: typeof ledgerSelect }>;
type AnalysisRow = Prisma.AnalysisGetPayload<{ select: typeof analysisSelect }>;

const toLedgerEntry = ({ actor, ...row }: LedgerRow) => ({ ...row, by: actor?.email ?? null });
const toAnalysis = ({ resume, ...row }: AnalysisRow) => ({ ...row, fileName: resume.fileName });

export interface AbuseSignal {
    id: string;
    kind: AbuseKind;
    /** The start of the hash, enough to tell groups apart. Never the IP, device id or file itself. */
    value: string;
    count: number;
    users: { id: string; email: string }[];
    lastSeenAt: Date;
}

@Injectable()
export class AdminService {
    constructor(private readonly prisma: PrismaService) {}

    async userOverview(userId: string) {
        const [user, credit, ledger, analyses] = await Promise.all([
            this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
            this.prisma.credit.findUnique({ where: { userId }, select: { balance: true } }),
            this.prisma.creditTransaction.findMany({
                where: { userId },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                take: RECENT_LIMIT,
                select: ledgerSelect,
            }),
            this.prisma.analysis.findMany({
                where: { userId },
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                take: RECENT_LIMIT,
                select: analysisSelect,
            }),
        ]);
        if (!user) throw new NotFoundException('User not found');

        return { balance: credit?.balance ?? 0, ledger: ledger.map(toLedgerEntry), analyses: analyses.map(toAnalysis) };
    }


    async adjustCredits(actor: AuditActor, input: AdjustCreditsData) {
        const user = await this.prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
        if (!user) throw new NotFoundException('No user has that email.');

        const grant = input.direction === 'grant';
        const delta = grant ? input.amount : -input.amount;

        return this.prisma.$transaction(async (tx) => {
            if (grant) {
                await tx.credit.upsert({
                    where: { userId: user.id },
                    create: { userId: user.id, balance: input.amount },
                    update: { balance: { increment: input.amount } },
                });
            } else {
                // The balance check and the decrement are one statement, so two revokes at once can't overdraw it
                const { count } = await tx.credit.updateMany({
                    where: { userId: user.id, balance: { gte: input.amount } },
                    data: { balance: { decrement: input.amount } },
                });
                if (count === 0) {
                    const current = await tx.credit.findUnique({ where: { userId: user.id }, select: { balance: true } });
                    const balance = current?.balance ?? 0;
                    throw new BadRequestException(`They only have ${balance} credit${balance === 1 ? '' : 's'}.`);
                }
            }

            await tx.creditTransaction.create({
                data: { userId: user.id, delta, reason: grant ? 'GRANT' : 'REVOKE', note: input.note, actorId: actor.id },
            });
            await tx.auditLog.create({
                data: auditEntry(
                    actor,
                    grant ? 'CREDITS_GRANT' : 'CREDITS_REVOKE',
                    user.id,
                    `${grant ? '+' : '−'}${input.amount} · ${input.note}`,
                ),
            });

            const credit = await tx.credit.findUnique({ where: { userId: user.id }, select: { balance: true } });
            return { balance: credit?.balance ?? 0 };
        });
    }


    async listAudit() {
        const rows = await this.prisma.auditLog.findMany({
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: LIST_LIMIT,
        });

        const userIds = [...new Set(rows.map((r) => r.targetId).filter((id): id is string => !!id && UUID.test(id)))];
        const users = await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, email: true } });
        const emails = new Map(users.map((u) => [u.id, u.email]));

        return rows.map((r) => ({
            id: r.id,
            createdAt: r.createdAt,
            action: r.action,
            actor: { id: r.actorId, email: r.actorEmail, role: r.actorRole },
            targetId: r.targetId,
            target: (r.targetId && emails.get(r.targetId)) ?? r.targetId,
            detail: r.detail,
        }));
    }

    async abuseSignals(kind?: AbuseKind): Promise<AbuseSignal[]> {
        const kinds: AbuseKind[] = kind ? [kind] : ['ip', 'device', 'resume'];
        const groups = await Promise.all(
            kinds.map((k) => (k === 'resume' ? this.sharedResumes() : this.sharedClaims(k === 'ip' ? 'ipHash' : 'deviceHash'))),
        );
        return groups.flat().sort((a, b) => b.count - a.count || b.lastSeenAt.getTime() - a.lastSeenAt.getTime());
    }

    async stats() {
        const now = new Date(Date.now() + IST_OFFSET_MS);
        const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - IST_OFFSET_MS);

        const [analysesThisMonth, signals] = await Promise.all([
            this.prisma.analysis.count({ 
                where: { 
                    createdAt: { 
                        gte: monthStart 
                    } 
                } 
            }),
            this.abuseSignals(),
        ]);

        return { 
            analysesThisMonth, 
            abuseSignals: signals.length 
        };
    }

    private async sharedClaims(field: 'ipHash' | 'deviceHash'): Promise<AbuseSignal[]> {
        const kind: AbuseKind = field === 'ipHash' ? 'ip' : 'device';

        const groups =
            field === 'ipHash'
                ? (
                      await this.prisma.welcomeClaim.groupBy({
                          by: ['ipHash'],
                          where: { ipHash: { not: null }, userId: { not: null } },
                          _count: { _all: true },
                          _max: { claimedAt: true },
                          having: { ipHash: { _count: { gt: 1 } } },
                          orderBy: { _count: { ipHash: 'desc' } },
                          take: ABUSE_LIMIT,
                      })
                  ).map((g) => ({ hash: g.ipHash!, count: g._count._all, lastSeenAt: g._max.claimedAt! }))
                : (
                      await this.prisma.welcomeClaim.groupBy({
                          by: ['deviceHash'],
                          where: { deviceHash: { not: null }, userId: { not: null } },
                          _count: { _all: true },
                          _max: { claimedAt: true },
                          having: { deviceHash: { _count: { gt: 1 } } },
                          orderBy: { _count: { deviceHash: 'desc' } },
                          take: ABUSE_LIMIT,
                      })
                  ).map((g) => ({ hash: g.deviceHash!, count: g._count._all, lastSeenAt: g._max.claimedAt! }));
        if (groups.length === 0) return [];

        const hashes = groups.map((g) => g.hash);
        const claims = await this.prisma.welcomeClaim.findMany({
            where: field === 'ipHash' ? { ipHash: { in: hashes } } : { deviceHash: { in: hashes } },
            select: { ipHash: true, deviceHash: true, user: { select: { id: true, email: true } } },
        });

        return groups.map((g) => {
            return {
                id: `${kind}:${g.hash}`,
                kind,
                value: g.hash.slice(0, 12),
                count: g.count,
                users: claims.filter((c) => c[field] === g.hash && c.user).map((c) => c.user!),
                lastSeenAt: g.lastSeenAt,
            };
        });
    }

    private async sharedResumes(): Promise<AbuseSignal[]> {
        const groups = await this.prisma.resume.groupBy({
            by: ['contentHash'],
            _count: { _all: true },
            _max: { createdAt: true },
            having: { contentHash: { _count: { gt: 1 } } },
            orderBy: { _count: { contentHash: 'desc' } },
            take: ABUSE_LIMIT,
        });

        if (groups.length === 0) return [];

        const resumes = await this.prisma.resume.findMany({
            where: { 
                contentHash: { 
                    in: groups.map((g) => g.contentHash) 
                } 
            },
            select: { 
                contentHash: true, 
                user: { 
                    select: { 
                        id: true, 
                        email: true 
                    } 
                } 
            },
        });

        return groups.map((g) => ({
            id: `resume:${g.contentHash}`,
            kind: 'resume' as const,
            value: g.contentHash.slice(0, 12),
            count: g._count._all,
            users: resumes.filter((r) => r.contentHash === g.contentHash).map((r) => r.user),
            lastSeenAt: g._max.createdAt!,
        }));
    }
}
