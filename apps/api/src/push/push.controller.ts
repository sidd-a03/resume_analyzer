import { Body, Controller, Delete, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import {
    registerPushTokenSchema,
    removePushTokenSchema,
    type RegisterPushTokenInput,
    type RemovePushTokenInput,
} from '@repo/validation';
import { PushService } from './push.service.js';


@Controller('push-tokens')
export class PushController {
    constructor(private readonly push: PushService) {}

    @Throttle({ medium: { limit: 10, ttl: 60_000 } })
    @Post()
    @HttpCode(204)
    async register(@Session() session: UserSession, @Body({ schema: registerPushTokenSchema }) body: RegisterPushTokenInput) {
        await this.push.register(session.user.id, body);
    }

    @Throttle({ medium: { limit: 10, ttl: 60_000 } })
    @Delete()
    @HttpCode(204)
    async remove(@Session() session: UserSession, @Body({ schema: removePushTokenSchema }) body: RemovePushTokenInput) {
        await this.push.remove(session.user.id, body.token);
    }
}
