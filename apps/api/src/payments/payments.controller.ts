import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import {
  createOrderSchema,
  verifyPaymentSchema,
  type CreateOrderInput,
  type VerifyPaymentInput,
} from '@repo/validation';
import { PaymentsService } from './payments.service.js';


@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Throttle({ medium: { limit: 10, ttl: 60_000 } })
  @Post('orders')
  createOrder(@Session() session: UserSession, @Body({ schema: createOrderSchema }) body: CreateOrderInput) {
    return this.paymentsService.createOrder(session.user.id, body.packId);
  }

  @Throttle({ medium: { limit: 10, ttl: 60_000 } })
  @Post('verify')
  @HttpCode(200)
  verify(@Session() session: UserSession, @Body({ schema: verifyPaymentSchema }) body: VerifyPaymentInput) {
    return this.paymentsService.verify(session.user.id, body);
  }

  @Get(':id')
  get(@Session() session: UserSession, @Param('id', ParseUUIDPipe) id: string) {
    return this.paymentsService.get(session.user.id, id);
  }
}
