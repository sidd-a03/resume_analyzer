import type { CheckoutOrder, PackId, PaymentSummary, VerifyPaymentInput } from "@repo/validation"

import { ApiError, apiClientFetch } from "@/lib/api-client"

// Mutation functions for components/credits/buy-pack-button.tsx

const json = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
})


export const createOrder = (packId: PackId) => apiClientFetch<CheckoutOrder>("/payments/orders", json({ packId }))

/** Step 3: the API checks Razorpay's signature and adds the credits */
export const verifyPayment = (input: VerifyPaymentInput) => apiClientFetch<PaymentSummary>("/payments/verify", json(input))

/** The money has already moved by the time we verify, so retry if only the network failed */
export const retryOnNetworkError = (failures: number, error: Error) =>
  error instanceof ApiError && error.status === 0 && failures < 3
