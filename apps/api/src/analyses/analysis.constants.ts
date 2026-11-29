import type { JobsOptions } from 'bullmq';

export const ANALYSIS_QUEUE = 'analysis';
export const ANALYZE_JOB = 'analyze';

export type AnalyzeJobData = { 
    analysisId: string 
};

export const PROMPT_VERSION = '2026-11-v2';

export const ANALYZE_JOB_OPTIONS: JobsOptions = {
    attempts: 2,
    backoff: { type: 'exponential', delay: 15_000 },
    removeOnComplete: true,
    removeOnFail: 1000,
};

export const WORKER_CONCURRENCY = 3;

/**
 * An idle worker keeps asking Redis for work, and hosted Redis (Upstash) bills per command. BullMQ's defaults (wait 5s
 * for a job, check for stalled jobs every 30s) cost millions of commands a month while nothing happens. A new job
 * still wakes the waiting worker at once, so the longer wait doesn't slow anything down.
 */
export const WORKER_DRAIN_DELAY_S = 300;
// How soon a job whose worker died is picked up again
export const STALLED_CHECK_MS = 5 * 60 * 1000;

export const SWEEP_EVERY_MS = 5 * 60 * 1000;
export const STUCK_AFTER_MS = 10 * 60 * 1000;
