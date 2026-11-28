import { z } from "zod";

import { PACK_IDS, type PackId } from "./pricing.js";

export const MIN_ORDER_PAISE = 100;

export const createOrderSchema = z.object({
    packId: z.enum(PACK_IDS),
});

export const verifyPaymentSchema = z.object({
    razorpayOrderId: z.string().trim().min(1).max(64),
    razorpayPaymentId: z.string().trim().min(1).max(64),
    razorpaySignature: z.string().trim().regex(/^[0-9a-f]{64}$/i, "Invalid signature"),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;

export type PaymentStatus = "pending" | "paid" | "failed";

export interface CheckoutOrder {
    paymentId: string;
    orderId: string;
    amountPaise: number;
    currency: string;
    keyId: string;
    packName: string;
    credits: number;
    prefill: { name: string; email: string; contact?: string };
}

export interface PaymentSummary {
    id: string;
    packId: PackId;
    credits: number;
    status: PaymentStatus;
}
