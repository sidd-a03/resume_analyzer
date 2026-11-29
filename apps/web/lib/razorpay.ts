// Razorpay Standard Checkout: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js"

/** What Razorpay hands `handler` after a successful payment. Send all three to the API to verify. */
export interface RazorpaySuccess {
  razorpay_payment_id: string
  razorpay_order_id: string
  razorpay_signature: string
}

export interface RazorpayFailure {
  error: { code: string; description: string; reason?: string; source?: string; step?: string }
}

export interface RazorpayOptions {
  key: string
  amount: number
  currency: string
  order_id: string
  name: string
  description?: string
  prefill?: { name?: string; email?: string; contact?: string }
  theme?: { color?: string }
  handler: (response: RazorpaySuccess) => void
  modal?: { ondismiss?: () => void; confirm_close?: boolean }
}

interface RazorpayInstance {
  open(): void
  on(event: "payment.failed", callback: (response: RazorpayFailure) => void): void
}

type RazorpayConstructor = new (options: RazorpayOptions) => RazorpayInstance

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor
  }
}

let loading: Promise<RazorpayConstructor> | null = null


export function loadRazorpay(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay)

  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script")
    script.src = CHECKOUT_SRC
    script.async = true
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay)
      else fail()
    }
    script.onerror = fail
    document.body.appendChild(script)

    function fail() {
      // Let the next click try again (e.g. after the user turns off an ad blocker)
      loading = null
      script.remove()
      reject(new Error("Couldn't load the payment window. Check your connection or ad blocker and try again."))
    }
  })

  return loading
}
