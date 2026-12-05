import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Roles, Session, UserHasPermission, type UserSession } from '@thallesp/nestjs-better-auth';
import { abuseQuerySchema, adjustCreditsSchema, type AbuseQuery, type AdjustCreditsData } from '@repo/validation';
import { AdminService } from './admin.service.js';


@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Roles(['admin', 'superadmin'])
  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @UserHasPermission({ permissions: { user: ['get'], analysis: ['view-any'] } })
  @Get('users/:id')
  userOverview(@Param('id', ParseUUIDPipe) id: string) {
    return this.admin.userOverview(id);
  }

  @UserHasPermission({ permissions: { credits: ['grant', 'revoke'] } })
  @Post('credits/adjust')
  adjustCredits(@Session() session: UserSession, @Body({ schema: adjustCreditsSchema }) body: AdjustCreditsData) {
    return this.admin.adjustCredits(session.user, body);
  }

  @Roles(['admin', 'superadmin'])
  @Get('audit')
  audit() {
    return this.admin.listAudit();
  }

  @Roles(['admin', 'superadmin'])
  @Get('abuse')
  abuse(@Query({ schema: abuseQuerySchema }) query: AbuseQuery) {
    return this.admin.abuseSignals(query.kind);
  }
}
