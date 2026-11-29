import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { AppConfig } from '../config/configuration.js';

@Injectable()
export class KeepAliveService {
    private readonly logger = new Logger(KeepAliveService.name);
    private readonly url: string | null;

    constructor(config: ConfigService<AppConfig, true>) {
        const base = config.get('keepAliveUrl', { infer: true });
        this.url = base ? new URL('/api/health', base).toString() : null;
    }

    @Cron(CronExpression.EVERY_10_MINUTES, { name: 'keep-alive' })
    async ping() {
        if (!this.url) return;
        try {
            const res = await fetch(this.url, { signal: AbortSignal.timeout(10_000) });
            if (!res.ok) this.logger.warn(`Keep-alive ping got ${res.status}`);
        } catch (error) {
            this.logger.warn(`Keep-alive ping failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
