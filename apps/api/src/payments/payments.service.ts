import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import {
    BadRequestException,
    ConflictException,
    Injectable,
    InternalServerErrorException,
    Logger,
    NotFoundException,
    ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CreditPack, PackPrice, Payment } from '@repo/database';
import {
    MIN_ORDER_PAISE,
    type CheckoutOrder,
    type PackId,
    type PaymentSummary,
    type VerifyPaymentInput,
} from '@repo/validation';
import { Redis } from 'ioredis';
import Razorpay from 'razorpay';
import { v7 as uuidv7 } from 'uuid';
import { PrismaService } from '../common/prisma/prisma.service.js';
import type { AppConfig } from '../config/configuration.js';
import {
    CHECKOUT_LOCK_MS,
    CONFIRM_LATER,
    CURRENCY,
    NOT_CONFIRMED,
    PROVIDER,
    RELEASE_LOCK_SCRIPT,
    toEnum,
    toId,
    toStatus,
} from './constants/payment.constants.js';
import type { RazorpayError } from './types/payment.type.js';

@Injectable()
export class PaymentsService {
    private readonly logger = new Logger(PaymentsService.name);
    private readonly keyId: string | undefined;
    private readonly keySecret: string | undefined;
    private readonly razorpay: Razorpay | null;

    constructor(
        private readonly prisma: PrismaService,
        private readonly redis: Redis,
        config: ConfigService<AppConfig, true>,
    ) {
        const { keyId, keySecret } = config.getOrThrow('razorpay', { infer: true });
        this.keyId = keyId;
        this.keySecret = keySecret;

        this.razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret })
        if (!this.razorpay) this.logger.warn('RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not set: buying credits is disabled');
    }


    async createOrder(userId: string, packId: PackId): Promise<CheckoutOrder> {
        const razorpay = this.requireRazorpay();

        const [pack, user] = await Promise.all([
            this.prisma.packPrice.findUnique({ 
                where: { 
                    pack: toEnum(packId)
                }
            }),
            this.prisma.user.findUniqueOrThrow({
                where: { id: userId },
                select: { name: true, email: true, phoneNumber: true },
            }),
        ]);

        if (!pack?.active) throw new NotFoundException("That pack isn't available.");

        if (pack.pricePaise < MIN_ORDER_PAISE) {
            this.logger.error(`Pack ${pack.pack} costs ${pack.pricePaise} paise, below Razorpay's minimum`);
            throw new InternalServerErrorException("That pack can't be bought right now.");
        }

        return this.withCheckoutLock(userId, async () => {

            const open = await this.reusableOrder(userId, pack);
            if (open) return this.toCheckout(open, pack, user);

            const paymentId = uuidv7();

            let order: { 
                id: string 
            };

            try {
                order = await razorpay.orders.create({
                    amount: pack.pricePaise,
                    currency: CURRENCY,
                    receipt: paymentId,
                    notes: { 
                        paymentId, 
                        userId, 
                        pack: pack.pack 
                    },
                });
            } catch (error) {
                throw this.razorpayFailure('create order', error);
            }

            const payment = await this.prisma.payment.create({
                data: {
                    id: paymentId,
                    pack: pack.pack,
                    credits: pack.credits,
                    amountPaise: pack.pricePaise,
                    currency: CURRENCY,
                    provider: PROVIDER,
                    providerOrderId: order.id,
                    userId,
                },
            });

            return this.toCheckout(payment, pack, user);
        });
    }

    private async reusableOrder(userId: string, pack: PackPrice): Promise<Payment | null> {
        const open = await this.prisma.payment.findFirst({
            where: { 
                userId, 
                pack: pack.pack, 
                status: 'PENDING' 
            },
            orderBy: { 
                createdAt: 'desc'
            },
        });

        if (!open) return null;

        if (open.amountPaise !== pack.pricePaise || open.credits !== pack.credits) return this.close(open, 'price changed');

        let order: { 
            status: string 
        };

        try {
            order = await this.requireRazorpay().orders.fetch(open.providerOrderId);
        } catch (error) {
            // Razorpay doesn't know this order, e.g. the API keys now belong to a different account
            const status = (error as RazorpayError).statusCode;
            if (status === 400 || status === 404) return this.close(open, 'order not found on Razorpay');
            throw this.razorpayFailure('fetch order', error);
        }

        if (order.status !== 'paid') return open; // "created" or "attempted": still payable

        // Paid, but step 3 never reached us (e.g. the tab closed right after paying). Add the credits
        // now, then make a new order for this new purchase.
        await this.settlePaidOrder(open);
        return null;
    }

    private async settlePaidOrder(payment: Payment) {
        let captured: { 
            id: string 
        } | undefined;
        
        try {
            const { items } = await this.requireRazorpay().orders.fetchPayments(payment.providerOrderId);
            // Same rule as verify: money taken, and exactly the amount this order was made for
            captured = items.find((p) => p.status === 'captured' && Number(p.amount) === payment.amountPaise);

        } catch (error) {
            throw this.razorpayFailure('fetch order payments', error);
        }

        if (!captured) {
            this.logger.warn(`Order ${payment.providerOrderId} is paid but has no captured payment yet`);
            return;
        }
        
        if (await this.markPaid(payment, captured.id)) {
            this.logger.log(`Payment ${payment.id} settled late: ${payment.credits} credits for user ${payment.userId}`);
        }
    }

    private async close(payment: Payment, reason: string) {
        await this.prisma.payment.updateMany({ 
            where: { 
                id: payment.id, 
                status: 'PENDING' 
            }, 
            data: { 
                status: 'FAILED'
            } 
        });
        this.logger.log(`Closed open payment ${payment.id}: ${reason}`);
        return null;
    }

    private async withCheckoutLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
        const key = `lock:checkout:${userId}`;
        // A value only this request knows, so the release below can't remove a lock someone else took
        // after ours expired (when fn runs longer than CHECKOUT_LOCK_MS)
        const token = randomUUID();
        const locked = await this.redis.set(key, token, 'PX', CHECKOUT_LOCK_MS, 'NX').catch((error: unknown) => {
            this.logger.warn(`Checkout lock unavailable, continuing without it: ${(error as Error).message}`);
            return 'OK' as const;
        });

        if (locked !== 'OK') throw new ConflictException('Your payment window is already opening.');

        try {
            return await fn();
        } finally {
            await this.redis.eval(RELEASE_LOCK_SCRIPT, 1, key, token).catch(() => undefined);
        }
    }

    private toCheckout(
        payment: Pick<Payment, 'id' | 'providerOrderId' | 'amountPaise' | 'currency' | 'credits'>,
        pack: Pick<PackPrice, 'name'>,
        user: { name: string; email: string; phoneNumber: string | null },
    ): CheckoutOrder {
        return {
            paymentId: payment.id,
            orderId: payment.providerOrderId,
            amountPaise: payment.amountPaise,
            currency: payment.currency,
            keyId: this.keyId!,
            packName: pack.name,
            credits: payment.credits,
            prefill: { name: user.name, email: user.email, ...(user.phoneNumber && { contact: user.phoneNumber }) },
        };
    }

    /**
     * Step 3: the browser sends back what Razorpay gave it. Only Razorpay and we know the key secret,
     * so a matching signature proves this payment really happened for this order.
     */
    async verify(userId: string, input: VerifyPaymentInput): Promise<PaymentSummary> {
        this.requireRazorpay();

        if (!this.signatureMatches(input.razorpayOrderId, input.razorpayPaymentId, input.razorpaySignature)) {
            this.logger.warn(`Signature mismatch for order ${input.razorpayOrderId} (user ${userId})`);
            throw new BadRequestException(NOT_CONFIRMED);
        }

        const payment = await this.prisma.payment.findUnique({ 
            where: { 
                providerOrderId: input.razorpayOrderId 
            } 
        });

        if (!payment || payment.userId !== userId) throw new NotFoundException('Payment not found');

        if (payment.status === 'PAID') {
            if (payment.providerPaymentId === input.razorpayPaymentId) return this.summary(payment);
            throw new BadRequestException('This order has already been paid.');
        }

        // The signature only proves the bank put the money on hold. Credits wait until it's collected.
        await this.ensureCaptured(payment, input.razorpayPaymentId);

        if (await this.markPaid(payment, input.razorpayPaymentId)) {
            this.logger.log(`Payment ${payment.id} paid: ${payment.credits} credits for user ${userId}`);
        }
        return { ...this.summary(payment), status: 'paid' };
    }

    /**
     * A payment goes  authorized (money on hold)  →  captured (money taken). An authorized payment that
     * is never captured is refunded by Razorpay after a few days, so credits given at "authorized" could
     * be kept for free. This asks Razorpay for the payment, checks it is the one we expect, and captures
     * it if the account didn't do so automatically. Throws unless the money has been taken.
     */
    private async ensureCaptured(payment: Payment, providerPaymentId: string) {
        const razorpay = this.requireRazorpay();

        let rp: { 
            status: string; 
            order_id: string; 
            amount: number | string; 
            currency: string 
        };
        
        try {
            rp = await razorpay.payments.fetch(providerPaymentId);
        } catch (error) {
            throw this.razorpayFailure('fetch payment', error, CONFIRM_LATER);
        }

        // Exactly this order, for exactly the amount we stored when the order was made
        if (rp.order_id !== payment.providerOrderId || Number(rp.amount) !== payment.amountPaise || rp.currency !== payment.currency) {
            this.logger.error(
                `Payment ${providerPaymentId} doesn't match ${payment.id}: order ${rp.order_id}, ${rp.amount} ${rp.currency} ` +
                    `(expected ${payment.providerOrderId}, ${payment.amountPaise} ${payment.currency})`,
            );
            throw new BadRequestException(NOT_CONFIRMED);
        }

        if (rp.status === 'captured') return;

        if (rp.status === 'authorized') {
            try {
                const captured = await razorpay.payments.capture(providerPaymentId, payment.amountPaise, payment.currency);
                if (captured.status === 'captured') return;
            } catch (error) {
                // Auto-capture may have run between our fetch and our capture; that's a success too
                const again = await razorpay.payments.fetch(providerPaymentId).catch(() => null);
                if (again?.status === 'captured') return;
                throw this.razorpayFailure('capture payment', error, CONFIRM_LATER);
            }
        }

        // created / failed / refunded, or a capture that didn't stick
        this.logger.warn(`Payment ${providerPaymentId} for ${payment.id} is "${rp.status}", not captured: no credits`);
        throw new BadRequestException(NOT_CONFIRMED);
    }

    /**
     * Marks the payment PAID and adds its credits, in one transaction. Returns false when it was
     * already PAID: "only if still not PAID" makes this the one place that can flip a payment, so two
     * requests racing here add the credits once.
     */
    private markPaid(payment: Payment, providerPaymentId: string) {
        return this.prisma.$transaction(async (tx) => {
            const flipped = await tx.payment.updateMany({
                where: { id: payment.id, status: { not: 'PAID' } },
                data: { status: 'PAID', providerPaymentId, paidAt: new Date() },
            });
            if (flipped.count === 0 || !payment.userId) return false;

            await tx.credit.upsert({
                where: { userId: payment.userId },
                create: { userId: payment.userId, balance: payment.credits },
                update: { balance: { increment: payment.credits } },
            });

            // paymentId is unique on the ledger, a second guard against adding the credits twice
            await tx.creditTransaction.create({
                data: { userId: payment.userId, delta: payment.credits, reason: 'PURCHASE', paymentId: payment.id },
            });
            return true;
        });
    }

    /** For the banner on /credits after checkout */
    async get(userId: string, id: string): Promise<PaymentSummary> {
        const payment = await this.prisma.payment.findUnique({ where: { id } });
        if (!payment || payment.userId !== userId) throw new NotFoundException('Payment not found');
        return this.summary(payment);
    }

    /** Checkout's signature: HMAC-SHA256(order_id + "|" + payment_id, key_secret) */
    private signatureMatches(orderId: string, paymentId: string, signature: string) {
        return this.hmacMatches(`${orderId}|${paymentId}`, signature, this.keySecret!);
    }

    /** Compares in constant time, so response timing doesn't reveal how much of a guess was right */
    private hmacMatches(data: string | Buffer, signature: string, secret: string) {
        if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
        const expected = createHmac('sha256', secret).update(data).digest();
        const received = Buffer.from(signature, 'hex');
        return received.length === expected.length && timingSafeEqual(received, expected);
    }

    private summary(p: { id: string; pack: CreditPack; credits: number; status: 'PENDING' | 'PAID' | 'FAILED' }): PaymentSummary {
        return { 
            id: p.id, 
            packId: toId(p.pack), 
            credits: p.credits, 
            status: toStatus(p.status) 
        };
    }

    private requireRazorpay() {
        if (!this.razorpay) throw new ServiceUnavailableException('Buying credits is not available right now.');
        return this.razorpay;
    }

    /**
     * Razorpay errors are our server's problem, not the user's: a 401 from Razorpay means our keys are
     * wrong, and passing a 401 on would make the web app think the user's session expired.
     */
    private razorpayFailure(action: string, error: unknown, userMessage = "Couldn't start the payment. Please try again in a moment.") {
        const e = error as RazorpayError;
        
        const detail = `${e.statusCode ?? '?'} ${e.error?.code ?? ''} ${e.error?.description ?? (error as Error)?.message ?? ''}`.trim();

        if (e.statusCode === 401) this.logger.error(`Razorpay rejected our API keys during ${action}: ${detail}`);
        else this.logger.error(`Razorpay ${action} failed: ${detail}`);
        return new InternalServerErrorException(userMessage);
    }
}
