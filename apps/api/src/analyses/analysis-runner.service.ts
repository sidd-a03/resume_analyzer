import { Injectable, Logger } from '@nestjs/common';
import { AiModelError, AiOutputError } from '@nestjs/ai';
import { Prisma } from '@repo/database';
import { UnrecoverableError } from 'bullmq';
import { PrismaService } from '../common/prisma/prisma.service.js';
import { PushService } from '../push/push.service.js';
import { ResumeAnalyzer } from './resume-analyzer.service.js';

const typeLabel = { 
    PREVIEW: 'Free preview', 
    FULL: 'Full analysis', 
    JOB_MATCH: 'Job match' 
} as const;

export function errorCode(error: unknown) {
    if (error instanceof UnrecoverableError) return error.message; // already a code, e.g. TEXT_EXPIRED
    if (error instanceof AiOutputError) return 'AI_BAD_OUTPUT';
    if (error instanceof AiModelError) return 'AI_UNAVAILABLE';
    return 'INTERNAL_ERROR';
}

@Injectable()
export class AnalysisRunner {
    private readonly logger = new Logger(AnalysisRunner.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly analyzer: ResumeAnalyzer,
        private readonly push: PushService,
    ) {}

    async run(analysisId: string) {
        const a = await this.prisma.analysis.findUnique({
            where: { 
                id: analysisId
             },
            include: { 
                resume: { 
                    select: { 
                        textContent: true 
                    } 
                } 
            },
        });

        if (!a || a.status === 'SUCCEEDED' || a.status === 'FAILED') return;

        if (!a.resume.textContent) throw new UnrecoverableError('TEXT_EXPIRED');

        await this.prisma.analysis.update({ 
            where: { 
                id: a.id 
            }, 
            data: { 
                status: 'RUNNING', 
                progressStep: 1 
            }
        });

        const out = await this.analyzer.analyze({
            type: a.type,
            resumeText: a.resume.textContent,
            jobTitle: a.jobTitle,
            jobDescription: a.jobDescription,
        })
        .catch((error: unknown) => {
            // The AI layer already retried and tried the fallback model. Running the whole job again 15s later
            // only doubles the wait, so fail now: the processor refunds right away.
            if (error instanceof AiModelError) {
                this.logger.warn(`AI unavailable for analysis ${a.id}: ${error.message}`);
                throw new UnrecoverableError('AI_UNAVAILABLE');
            }
            throw error;
        });

        // A quick review (the lighter fallback model answered) costs half, rounded down: the rest goes back
        const creditsReturned = out.report.kind === 'full' && out.report.quick ? Math.ceil(a.creditsSpent / 2) : 0;
        const report = creditsReturned ? { ...out.report, creditsReturned } : out.report;

        await this.prisma.$transaction(async (tx) => {
            await tx.analysis.update({
                where: { 
                    id: a.id 
                },
                data: {
                    status: 'SUCCEEDED',
                    progressStep: 2,
                    result: report,
                    score: out.score,
                    model: out.model,
                    inputTokens: out.usage.inputTokens,
                    outputTokens: out.usage.outputTokens,
                    error: null,
                    completedAt: new Date(),
                },
            });

            if (!creditsReturned) return;

            // @@unique([analysisId, reason]) allows one REFUND per analysis, so a rerun can't return credits twice
            await tx.creditTransaction.create({
                data: { 
                    userId: a.userId, 
                    delta: creditsReturned, 
                    reason: 'REFUND', 
                    analysisId: a.id 
                },
            });

            await tx.credit.update({ 
                where: { 
                    userId: a.userId 
                }, 
                data: { 
                    balance: { 
                        increment: creditsReturned 
                    } 
                } 
            });
        });

        // push notification in every device
        void this.push.notifyUser(a.userId, {
            title: 'Your resume review is ready',
            body: `${typeLabel[a.type]}: ${out.score}/100. Tap to see what to fix.`,
            url: `/analysis/${a.id}`,
        });
    }

    async failAndRefund(analysisId: string, code: string) {

        const closed = await this.prisma.analysis.updateMany({
            where: { 
                id: analysisId, 
                status: { 
                    in: ['QUEUED', 'RUNNING']
                } 
            },
            data: { 
                status: 'FAILED', 
                error: code, 
                completedAt: new Date() 
            },
        });

        if (closed.count === 0) return;

        const a = await this.prisma.analysis.findUniqueOrThrow({
            where: { 
                id: analysisId 
            },
            select: { 
                userId: true, 
                creditsSpent: true 
            },
        });

        this.logger.warn(`Analysis ${analysisId} failed: ${code}`);

        void this.push.notifyUser(a.userId, {
            title: 'Your analysis failed',
            body: a.creditsSpent > 0 ? 'Your credits are refunded. Tap to try again.' : 'Tap to try again.',
            url: `/analysis/${analysisId}`,
        });

        if (a.creditsSpent === 0) return;

        try {
            await this.prisma.$transaction(async (tx) => {
                await tx.creditTransaction.create({
                    data: { 
                        userId: a.userId, 
                        delta: a.creditsSpent, 
                        reason: 'REFUND', 
                        analysisId 
                    },
                });

                await tx.credit.update({ 
                    where: { 
                        userId: a.userId 
                    }, 
                    data: { 
                        balance: { 
                            increment: a.creditsSpent 
                        } 
                    } 
                });

                await tx.analysis.update({ 
                    where: { 
                        id: analysisId 
                    }, 
                    data: { 
                        refunded: true 
                    } 
                });
            });

        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return; // already refunded
            throw error;
        }
    }
}
