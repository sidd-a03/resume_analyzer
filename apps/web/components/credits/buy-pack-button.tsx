"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Loader2 } from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { pluralCredits } from "@/constants/analysis"
import { brand } from "@/constants/brand"
import type { PackId } from "@repo/validation"
import { creditKeys } from "@/lib/queries/credits"
import { createOrder, retryOnNetworkError, verifyPayment } from "@/lib/queries/payments"
import { loadRazorpay } from "@/lib/razorpay"

/**
 * Razorpay Standard Checkout:
 *   1. our API creates an order (it reads the price, the browser only names the pack)
 *   2. Razorpay's modal takes the payment
 *   3. our API checks Razorpay's signature and adds the credits
 */
export function BuyPackButton({
  packId,
  label,
  highlighted,
}: {
  packId: PackId
  label: string
  highlighted: boolean
}) {
  const router = useRouter()
  const queryClient = useQueryClient()

  const verify = useMutation({
    mutationFn: verifyPayment,
    retry: retryOnNetworkError,
    onSuccess: (payment) => {
      toast.success(`Payment received. ${pluralCredits(payment.credits)} added.`, { id: payment.id })
      void queryClient.invalidateQueries({ queryKey: creditKeys.all })
      // Re-renders the server components, including the balance in the top bar
      router.refresh()
    },
    onError: (error) => toast.error(error.message, { duration: 10_000 }),
  })

  const checkout = useMutation({
    // Fetch the script while the API creates the order
    mutationFn: () => Promise.all([createOrder(packId), loadRazorpay()]),
    onSuccess: ([order, Razorpay]) => {
      const razorpay = new Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        order_id: order.orderId,
        name: brand.name,
        description: `${order.packName} pack: ${pluralCredits(order.credits)}`,
        prefill: order.prefill,
        handler: (response) =>
          verify.mutate({
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          }),
        modal: { ondismiss: () => toast("Payment cancelled.") },
      })
      // The modal stays open after a failure so the user can retry with another method
      razorpay.on("payment.failed", (response) => {
        toast.error(response.error.description || "The payment didn't go through. You weren't charged.")
      })
      razorpay.open()
    },
    onError: (error) => toast.error(error.message),
  })

  const pending = checkout.isPending || verify.isPending

  return (
    <Button
      size="lg"
      variant={highlighted ? "default" : "outline"}
      onClick={() => checkout.mutate()}
      disabled={pending}
      className="h-11 w-full rounded-lg"
    >
      {pending && <Loader2 className="animate-spin" />}
      {verify.isPending ? "Confirming…" : label}
    </Button>
  )
}
