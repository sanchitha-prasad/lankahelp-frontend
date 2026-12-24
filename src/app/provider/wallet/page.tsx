"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowDownLeft, ArrowUpRight, Banknote, Landmark, PlusCircle, Receipt, Wallet } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { ProviderNav } from "@/components/provider-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch, mapWalletTxn, submitPayHereCheckout, type PayHereInitResponse } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { formatLKR } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

function ProviderWalletInner() {
  const { t } = useT();
  const router = useRouter();
  const search = useSearchParams();
  const { provider, addTxns, updateProvider } = useStore();
  const [modal, setModal] = useState<"withdraw" | "topup" | null>(null);
  const [amount, setAmount] = useState("");
  const confirmedOrder = useRef<string | null>(null);

  const loadWallet = useCallback(() => {
    if (!provider.id) return;
    apiFetch<{
      available: number;
      pending: number;
      credit: number;
      cashCollected?: number;
      txns: { id: string; label: string; amount: number; kind: string; createdAt: string }[];
    }>(`/api/wallet/${encodeURIComponent(provider.id)}`)
      .then((res) => {
        updateProvider({
          wallet: {
            available: res.available,
            pending: res.pending,
            credit: res.credit,
            cashCollected: res.cashCollected ?? 0,
            txns: res.txns.map(mapWalletTxn),
          },
        });
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider.id]);

  useEffect(() => {
    loadWallet();
  }, [loadWallet]);

  // Confirm PayHere Sandbox return on localhost (guarded against double-run)
  useEffect(() => {
    const order = search.get("order");
    const status = search.get("topup");
    if (status === "success" && order && confirmedOrder.current !== order) {
      confirmedOrder.current = order;
      apiFetch(`/api/payments/sandbox-confirm/${encodeURIComponent(order)}`, { method: "POST" })
        .then(() => {
          toast.success("PayHere payment confirmed! Credit added to your wallet.");
          loadWallet();
          router.replace("/provider/wallet");
        })
        .catch(() => loadWallet());
    } else if (status === "cancelled") {
      toast.info("PayHere top-up cancelled");
      router.replace("/provider/wallet");
    }
  }, [search, loadWallet, router]);

  const handleWithdraw = async () => {
    const amt = Number(amount);
    if (amt <= 0 || amt > provider.wallet.available) {
      return toast.error("Enter an amount up to your available earnings");
    }
    if (provider.id) {
      await apiFetch(`/api/wallet/${encodeURIComponent(provider.id)}/withdraw`, {
        method: "POST",
        body: JSON.stringify({ amount: amt }),
      }).catch(() => {});
    }
    addTxns([{ label: `Bank transfer (${provider.bankAccount?.bank || "CEFT"})`, amount: -amt, kind: "WITHDRAWAL" }]);
    setModal(null);
    setAmount("");
    toast.success(`Withdrawal of ${formatLKR(amt)} queued`);
  };

  const handleTopup = async () => {
    const amt = Number(amount);
    if (amt < 500) return toast.error("Minimum top-up is LKR 500");
    if (provider.id) {
      try {
        const payRes = await apiFetch<PayHereInitResponse>("/api/payments/checkout", {
          method: "POST",
          body: JSON.stringify({
            kind: "TOPUP",
            providerId: provider.id,
            amount: amt,
            itemTitle: `LankaHelp Provider Credit Top-Up`,
            customerName: provider.name || "Provider",
            customerPhone: provider.phone || "0770000000",
            city: provider.baseTown || "Colombo",
          }),
        });
        if (payRes.configured && payRes.checkoutUrl && payRes.fields) {
          toast.info("Redirecting to PayHere secure checkout…");
          submitPayHereCheckout(payRes.checkoutUrl, payRes.fields);
          return;
        }
      } catch {}

      await apiFetch(`/api/wallet/${encodeURIComponent(provider.id)}/topup`, {
        method: "POST",
        body: JSON.stringify({ amount: amt }),
      }).catch(() => {});
    }
    addTxns([{ label: "Credit wallet top-up", amount: amt, kind: "TOPUP" }]);
    setModal(null);
    setAmount("");
    toast.success(`Added ${formatLKR(amt)} to your cash-job credit`);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader mode="provider" />
      <div className="flex flex-1">
        <ProviderNav />
        <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 p-4 pb-24 md:pb-8">
          <div>
            <h1 className="text-xl font-bold">{t("walletEarnings")}</h1>
            <p className="text-sm text-muted-foreground">
              Online payments settle to your bank; cash-job fees are deducted from your credit balance.
            </p>
          </div>

          {/* 3 Clear Balance Cards */}
          <div className="grid gap-4 md:grid-cols-3">
            <Card className="border-success/30 bg-success/5">
              <CardHeader>
                <CardDescription className="flex items-center gap-1.5 font-medium text-foreground">
                  <Landmark className="size-4 text-success" /> {t("bankPayoutBalance")}
                </CardDescription>
                <CardTitle className="text-2xl font-bold text-success">{formatLKR(provider.wallet.available)}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Earned from card / online customer payments.
                </p>
              </CardHeader>
              <CardContent>
                <Button
                  className="h-11 w-full"
                  disabled={provider.wallet.available <= 0}
                  onClick={() => {
                    setAmount(String(provider.wallet.available));
                    setModal("withdraw");
                  }}
                >
                  <Landmark className="size-4" />
                  {provider.wallet.available > 0 ? t("withdrawToBank") : "No online earnings yet"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardDescription className="flex items-center gap-1.5 font-medium text-foreground">
                  <Banknote className="size-4 text-success" /> {t("cashCollected")}
                </CardDescription>
                <CardTitle className="text-2xl font-bold">
                  {formatLKR(
                    provider.wallet.cashCollected ??
                      provider.wallet.txns.filter((x) => x.kind === "CASH_EARNING").reduce((a, x) => a + x.amount, 0)
                  )}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  Total cash received directly from customers on completed jobs.
                </p>
              </CardHeader>
            </Card>

            <Card className="border-primary/25 bg-primary/5">
              <CardHeader>
                <CardDescription className="flex items-center gap-1.5 font-medium text-foreground">
                  <Wallet className="size-4 text-primary" /> {t("cashJobCredit")}
                </CardDescription>
                <CardTitle className="text-2xl font-bold text-primary">{formatLKR(provider.wallet.credit)}</CardTitle>
                <p className="text-xs text-muted-foreground">
                  12% platform fee on cash jobs is deducted here (includes LKR 1,000 starter credit).
                </p>
              </CardHeader>
              <CardContent>
                <Button
                  variant="secondary"
                  className="h-11 w-full"
                  onClick={() => {
                    setAmount("1000");
                    setModal("topup");
                  }}
                >
                  <PlusCircle className="size-4" /> {t("topUpCredit")}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Transaction History */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Receipt className="size-4 text-primary" /> Recent Transactions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {provider.wallet.txns.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No transactions yet. Complete a job to see earnings and fee history here.
                </p>
              ) : (
                provider.wallet.txns.map((tx) => {
                  const positive = tx.amount >= 0;
                  return (
                    <div key={tx.id} className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm">
                      <div className="flex items-center gap-3">
                        <span
                          className={cn(
                            "flex size-9 shrink-0 items-center justify-center rounded-full",
                            positive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
                          )}
                        >
                          {positive ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                        </span>
                        <div>
                          <p className="flex items-center gap-2 font-medium">
                            <span>{tx.label}</span>
                            {tx.kind === "CASH_EARNING" && (
                              <Badge variant="outline" className="border-success/40 bg-success/10 text-[10px] text-success">
                                Cash on-site
                              </Badge>
                            )}
                          </p>
                          <p className="text-xs text-muted-foreground">{new Date(tx.at).toLocaleDateString("en-LK")}</p>
                        </div>
                      </div>
                      <span className={cn("font-semibold", positive ? "text-success" : "text-foreground")}>
                        {positive ? "+" : ""}
                        {formatLKR(tx.amount)}
                      </span>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </main>
      </div>

      {/* Withdraw / Top-up Modal */}
      <Dialog open={!!modal} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{modal === "withdraw" ? "Withdraw to Sri Lankan Bank (CEFT)" : "Top Up Cash-Job Credit"}</DialogTitle>
            <DialogDescription>
              {modal === "withdraw"
                ? `Available: ${formatLKR(provider.wallet.available)} → ${provider.bankAccount?.bank || "Add bank in Profile"}`
                : "Add credit (minimum LKR 500) to cover platform fees on cash jobs."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="w-amt">Amount (LKR)</Label>
            <Input id="w-amt" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-12 text-lg" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModal(null)}>
              Cancel
            </Button>
            <Button onClick={modal === "withdraw" ? handleWithdraw : handleTopup}>
              {modal === "withdraw" ? "Confirm Withdrawal" : "Confirm Top Up"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function ProviderWalletPage() {
  return (
    <Suspense>
      <ProviderWalletInner />
    </Suspense>
  );
}
