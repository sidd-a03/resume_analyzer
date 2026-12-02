import type { AuditAction, Prisma } from '@repo/database';

export interface AuditActor {
    id: string;
    email: string;
    role?: string | string[] | null;
}

export function auditEntry(
    actor: AuditActor,
    action: AuditAction,
    targetId: string | null,
    detail?: string,
): Prisma.AuditLogUncheckedCreateInput {
    return {
        action,
        actorId: actor.id,
        actorEmail: actor.email,
        actorRole: (Array.isArray(actor.role) ? actor.role.join(',') : actor.role) || 'unknown',
        targetId,
        detail: detail ?? null,
    };
}
