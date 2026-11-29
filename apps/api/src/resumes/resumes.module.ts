import { Module } from '@nestjs/common';
import { PrismaModule } from '../common/prisma/prisma.module.js';
import { ResumeRetentionService } from './resume-retention.service.js';
import { ResumesController } from './resumes.controller.js';
import { ResumesService } from './resumes.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [ResumesController],
  providers: [ResumesService, ResumeRetentionService],
})
export class ResumesModule {}
