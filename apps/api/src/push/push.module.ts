import { Module } from '@nestjs/common';
import { PrismaModule } from '../common/prisma/prisma.module.js';
import { PushController } from './push.controller.js';
import { PushService } from './push.service.js';

@Module({
    imports: [PrismaModule],
    controllers: [PushController],
    providers: [PushService],
    exports: [PushService],
})
export class PushModule {}
