import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RegisterPushTokenInput } from '@repo/validation';
import { Expo, type ExpoPushMessage } from 'expo-server-sdk';
import { PrismaService } from '../common/prisma/prisma.service.js';
import type { AppConfig } from '../config/configuration.js';


export type PushNotice = { 
    title: string; 
    body: string; 
    url: string 
};

const CHANNEL_ID = 'analyses';

@Injectable()
export class PushService {
    private readonly logger = new Logger(PushService.name);
    private readonly expo: Expo;

    constructor(
        private readonly prisma: PrismaService,
        config: ConfigService<AppConfig, true>,
    ) {
        this.expo = new Expo({ accessToken: config.get('expoAccessToken', { infer: true }) });
    }

    async register(userId: string, { token, platform }: RegisterPushTokenInput) {
        await this.prisma.pushToken.upsert({
            where: { token },
            create: { userId, token, platform },
            update: { userId, platform },
        });
    }

    async remove(userId: string, token: string) {
        await this.prisma.pushToken.deleteMany({ where: { userId, token } });
    }

    async notifyUser(userId: string, notice: PushNotice) {
        try {
            const rows = await this.prisma.pushToken.findMany({ 
                where: { userId }, 
                select: { token: true } 
            });
            
            const tokens = rows.map((r) => r.token).filter((t) => Expo.isExpoPushToken(t));
            if (tokens.length === 0) return;

            const messages: ExpoPushMessage[] = tokens.map((to) => ({
                to,
                title: notice.title,
                body: notice.body,
                data: { url: notice.url },
                sound: 'default',
                channelId: CHANNEL_ID,
                priority: 'high',
            }));

            const dead: string[] = [];
            
            for (const chunk of this.expo.chunkPushNotifications(messages)) {
                const tickets = await this.expo.sendPushNotificationsAsync(chunk);
                tickets.forEach((ticket, i) => {
                    if (ticket.status === 'ok') return;
                    if (ticket.details?.error === 'DeviceNotRegistered') {
                        const token = ticket.details.expoPushToken ?? (chunk[i]?.to as string | undefined);
                        if (token) dead.push(token);
                    } else {
                        this.logger.warn(`Push failed: ${ticket.details?.error ?? ticket.message}`);
                    }
                });
            }

            if (dead.length > 0) await this.prisma.pushToken.deleteMany({ where: { token: { in: dead } } });
        } catch (error) {
            this.logger.warn(`Push to user failed: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}
