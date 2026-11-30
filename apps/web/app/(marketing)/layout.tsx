import { GoogleOneTap } from "@/components/auth/google-one-tap"
import { Footer } from "@/components/layout/footer"
import { Navbar } from "@/components/layout/navbar"

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <GoogleOneTap />
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </>
  )
}
