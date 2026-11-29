import { Logger } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import {
    ANALYSIS_QUEUE,
    ANALYZE_JOB,
    STALLED_CHECK_MS,
    WORKER_CONCURRENCY,
    WORKER_DRAIN_DELAY_S,
    type AnalyzeJobData,
} from './analysis.constants.js';
import { AnalysisRunner, errorCode } from './analysis-runner.service.js';

@Processor(ANALYSIS_QUEUE, {
    concurrency: WORKER_CONCURRENCY,
    drainDelay: WORKER_DRAIN_DELAY_S,
    stalledInterval: STALLED_CHECK_MS,
})
export class AnalysisProcessor extends WorkerHost {
    private readonly logger = new Logger(AnalysisProcessor.name);

    constructor(
        private readonly runner: AnalysisRunner,
    ) {
        super();
    }

    async process(job: Job<AnalyzeJobData>) {
        // Skips any leftover job from the old BullMQ sweeper
        if (job.name !== ANALYZE_JOB) return;

        return this.runner.run(job.data.analysisId);
    }

    @OnWorkerEvent('failed')
    async onFailed(job: Job<AnalyzeJobData> | undefined, error: Error) {
        if (!job || job.name !== ANALYZE_JOB) return;

        const final = error.name === 'UnrecoverableError' || job.attemptsMade >= (job.opts.attempts ?? 1);

        this.logger.warn(`Job ${job.id} attempt ${job.attemptsMade} failed${final ? ' (final)' : ''}: ${error.message}`);
        
        if (final) await this.runner.failAndRefund(job.data.analysisId, errorCode(error));
    }
}
