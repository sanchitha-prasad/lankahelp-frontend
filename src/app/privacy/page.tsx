import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function PrivacyPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4">
        <Card>
          <CardHeader>
            <CardTitle>Privacy Policy</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              LankaHelp respects your privacy and collects only the information required to safely dispatch local
              services and prevent fraud in Sri Lanka.
            </p>
            <p>
              <b className="text-foreground">1. Information We Collect:</b> Mobile number (`+94`), GPS/map pin
              coordinates during active requests, Sri Lankan NIC &amp; live selfie (for provider KYC or cash-job
              verification), and job transaction records.
            </p>
            <p>
              <b className="text-foreground">2. Location &amp; Safety Sharing:</b> Live GPS coordinates are shared only
              with your assigned provider/customer during an active job and via any live tracking link you choose to
              share.
            </p>
            <p>
              <b className="text-foreground">3. Payments:</b> Online card and QR payments are processed securely by
              PayHere. LankaHelp does not store raw credit or debit card numbers.
            </p>
            <div className="flex gap-4 pt-2 text-xs">
              <Link href="/terms" className="text-primary underline">Terms &amp; Conditions</Link>
              <Link href="/refund" className="text-primary underline">Refund &amp; Cancellation Policy</Link>
              <Link href="/" className="text-primary underline">Back to Home</Link>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
