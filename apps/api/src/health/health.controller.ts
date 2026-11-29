import { Controller, Get } from '@nestjs/common';
import { AllowAnonymous } from '@thallesp/nestjs-better-auth';

@Controller('health')
export class HealthController {
    // Liveness only: answers as long as the process is up. It doesn't touch the database or Redis,
    // so the keep-alive ping costs nothing and a slow dependency never makes Render restart the API.
    // The global per-IP limits (10/s, 50/10s, 200/min) apply; the ping and Render's health checks stay far below them.
    @Get()
    @AllowAnonymous()
    check() {
        return { status: 'ok', uptime: Math.round(process.uptime()) };
    }
}
