import { CreditPack } from "@repo/database";
import { PackId, PaymentStatus } from "@repo/validation";

export const PROVIDER = 'razorpay';
export const CURRENCY = 'INR';
/** Longer than starting a checkout ever takes; if the process dies mid-way, the lock frees itself */
export const CHECKOUT_LOCK_MS = 15_000;

export const NOT_CONFIRMED = "We couldn't confirm this payment. If money left your account, contact support.";
/** Razorpay couldn't be reached or refused the capture: the payment may still be fine */
export const CONFIRM_LATER = "We couldn't confirm your payment yet. If money left your account, contact support and we'll sort it out.";

export const toId = (pack: CreditPack) => pack.toLowerCase() as PackId
export const toEnum = (id: PackId) => id.toUpperCase() as CreditPack;
export const toStatus = (status: 'PENDING' | 'PAID' | 'FAILED') => status.toLowerCase() as PaymentStatus;