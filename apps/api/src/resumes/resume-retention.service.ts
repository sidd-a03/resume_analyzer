import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@repo/database';
import { PrismaService } from '../common/prisma/prisma.service.js';
import {
    TEXT_CLEANUP_BATCH,
    TEXT_CLEANUP_CRON,
    TEXT_CLEANUP_GRACE_MS,
    TEXT_CLEANUP_MAX_BATCHES,
} from './resume-retention.constants.js';


@Injectable()
export class ResumeRetentionService {
    private readonly logger = new Logger(ResumeRetentionService.name);

    constructor(private readonly prisma: PrismaService) {}

    @Cron(CronExpression.EVERY_HOUR, { name: TEXT_CLEANUP_CRON })
    async runCleanup() {
        try {
            await this.clearExpiredText();
        } catch (error) {
            this.logger.error(`Resume text cleanup failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    async clearExpiredText() {
        const cutoff = new Date(Date.now() - TEXT_CLEANUP_GRACE_MS);
        let cleared = 0;

        const expired: Prisma.ResumeWhereInput = {
            expiresAt: { lte: cutoff },
            textContent: { not: null },
            analyses: { 
                none: { 
                    status: { 
                        in: ['QUEUED', 'RUNNING'] 
                    } 
                } 
            },
        };

        for (let batch = 0; batch < TEXT_CLEANUP_MAX_BATCHES; batch++) {

            const rows = await this.prisma.resume.findMany({
                where: expired,
                orderBy: { expiresAt: 'asc' },
                take: TEXT_CLEANUP_BATCH,
                select: { id: true },
            });

            if (rows.length === 0) break;

            const { count } = await this.prisma.resume.updateMany({
                where: { 
                    id: { 
                        in: rows.map((r) => r.id) 
                    }, 
                    ...expired 
                },
                data: { 
                    textContent: null 
                },
            });

            cleared += count;
            if (rows.length < TEXT_CLEANUP_BATCH) break;
        }

        if (cleared) this.logger.log(`Cleared the text of ${cleared} expired resumes`);
        return { cleared };
    }
}
