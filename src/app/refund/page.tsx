import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function RefundPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4">
        <Card>
          <CardHeader>
            <CardTitle>Refund &amp; Cancellation Policy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              <b className="text-foreground">1. Free Cancellation:</b> Customers may cancel a request free of charge
              before the provider is en route (or within 2 minutes of acceptance). Any online payment will be refunded
              in full within 3–5 working days.
            </p>
            <p>
              <b className="text-foreground">2. En-Route Cancellation:</b> If a customer cancels after the provider is
              already traveling to the location (`EN_ROUTE`), a LKR 500 travel fee may be deducted before refunding the
              remaining balance.
            </p>
            <p>
              <b className="text-foreground">3. Provider No-Show / Incomplete Work:</b> If a verified provider fails to
              arrive or does not complete the agreed service, the customer is entitled to a 100% refund of any online
              payment.
            </p>
            <div className="flex gap-4 pt-2 text-xs">
              <Link href="/terms" className="text-primary underline">Terms &amp; Conditions</Link>
              <Link href="/privacy" className="text-primary underline">Privacy Policy</Link>
              <Link href="/" className="text-primary underline">Back to Home</Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
