import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function TermsPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4">
        <Card>
          <CardHeader>
            <CardTitle>Terms &amp; Conditions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              LankaHelp connects customers in Sri Lanka with independent, verified local service providers (including
              roadside mechanics, home repair technicians, tree/garden workers, and local transport).
            </p>
            <p>
              <b className="text-foreground">1. Pricing &amp; Quotes:</b> Providers set their own base rates, per-unit
              rates, hourly rates, or visit fees. Any additional repair cost beyond an upfront visit fee must be
              submitted as an itemized quote in the app and approved by the customer before work begins.
            </p>
            <p>
              <b className="text-foreground">2. Safety &amp; Verification:</b> Both customers and providers must provide
              accurate `+94` mobile verification and, where required, Sri Lankan NIC verification. Arrival and
              Completion PINs must only be shared in person.
            </p>
            <p>
              <b className="text-foreground">3. Platform Fee:</b> LankaHelp charges a transparent Trust &amp; Safety
              booking fee (LKR 100) and a 12% service commission on completed jobs.
            </p>
            <div className="flex gap-4 pt-2 text-xs">
              <Link href="/privacy" className="text-primary underline">Privacy Policy</Link>
              <Link href="/refund" className="text-primary underline">Refund &amp; Cancellation Policy</Link>
              <Link href="/" className="text-primary underline">Back to Home</Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
