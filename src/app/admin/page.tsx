"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, Banknote, CheckCircle2, Landmark, Lock, LogOut, RefreshCw, ShieldAlert, ShieldCheck, Siren, TrendingUp, Users, XCircle, ZoomIn } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { apiFetch, type BackendJob, type BackendProvider } from "@/lib/api";
import { formatLKR } from "@/lib/pricing";
import { cn } from "@/lib/utils";

const TOKEN_KEY = "lankahelp-admin-token";

type Checklist = { nicMatch: boolean; selfieMatch: boolean; legible: boolean };
type OverviewData = {
  stats: {
    totalProviders: number;
    verifiedProviders: number;
    onlineProviders: number;
    totalJobs: number;
    completedJobs: number;
    gmv: number;
    commissionEarned: number;
    trustFeesEarned: number;
    platformRevenue: number;
    providerPayoutsOwed: number;
    providerCreditTotal: number;
    sosCount: number;
  };
  recentJobs: BackendJob[];
  recentTxns: {
    id: string;
    providerId: string;
    provider?: { name: string };
    jobId?: string | null;
    label: string;
    amount: number;
    kind: string;
    createdAt: string;
  }[];
  safetyEvents: { id: string; jobId: string; actorRole: string; kind: string; lat: number; lng: number; note?: string | null; createdAt: string }[];
};
type PayoutRow = {
  id: string;
  providerId: string;
  amount: number;
  bankName: string;
  bankAccountNo: string;
  bankHolder: string;
  status: "PENDING" | "PAID";
  reference?: string | null;
  createdAt: string;
  paidAt?: string | null;
  provider?: { name: string; user?: { phone: string } };
};

export default function AdminKycPage() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [providers, setProviders] = useState<BackendProvider[]>([]);
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [ceftRefs, setCeftRefs] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<"OVERVIEW" | "PAYOUTS" | "PENDING_REVIEW" | "VERIFIED_PRO" | "ACTION_REQUIRED">("OVERVIEW");
  const [loading, setLoading] = useState(false);
  const [policeMap, setPoliceMap] = useState<Record<string, boolean>>({});
  const [checks, setChecks] = useState<Record<string, Checklist>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [zoomImg, setZoomImg] = useState<{ label: string; src: string } | null>(null);

  useEffect(() => {
    const saved = sessionStorage.getItem(TOKEN_KEY);
    if (saved) setToken(saved);
  }, []);

  const loadPending = useCallback(async (authToken: string) => {
    setLoading(true);
    try {
      const [kycRes, ovRes, payRes] = await Promise.all([
        apiFetch<{ providers: BackendProvider[] }>("/api/admin/kyc", {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        apiFetch<OverviewData>("/api/admin/overview", {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        apiFetch<{ payouts: PayoutRow[] }>("/api/admin/payouts", {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);
      setProviders(kycRes.providers ?? []);
      setOverview(ovRes);
      setPayouts(payRes.payouts ?? []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to load KYC queue";
      if (msg.toLowerCase().includes("login") || msg.includes("401")) {
        sessionStorage.removeItem(TOKEN_KEY);
        setToken(null);
      }
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) loadPending(token);
  }, [token, loadPending]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    try {
      const res = await apiFetch<{ ok: boolean; token: string }>("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      sessionStorage.setItem(TOKEN_KEY, res.token);
      setToken(res.token);
      toast.success("Admin authenticated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid credentials");
    } finally {
      setLoggingIn(false);
    }
  };

  const getCheck = (id: string): Checklist => checks[id] ?? { nicMatch: false, selfieMatch: false, legible: false };
  const toggleCheck = (id: string, field: keyof Checklist) => {
    const cur = getCheck(id);
    setChecks((prev) => ({ ...prev, [id]: { ...cur, [field]: !cur[field] } }));
  };

  const decide = async (id: string, decision: "VERIFIED_PRO" | "ACTION_REQUIRED") => {
    if (!token) return;
    if (decision === "VERIFIED_PRO") {
      const c = getCheck(id);
      if (!c.nicMatch || !c.selfieMatch || !c.legible) {
        return toast.error("Complete all 3 verification checks before approving");
      }
    }
    if (decision === "ACTION_REQUIRED" && !(notes[id] || "").trim()) {
      return toast.error("Enter a reason so the provider knows what to fix");
    }

    const badges = decision === "VERIFIED_PRO" ? ["NIC_VERIFIED", ...(policeMap[id] ? ["POLICE_CLEARED"] : [])] : [];
    try {
      await apiFetch(`/api/admin/kyc/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ decision, badges, notes: notes[id]?.trim() }),
      });
      toast.success(decision === "VERIFIED_PRO" ? "Provider approved!" : "Returned to provider for re-upload");
      setProviders((prev) =>
        prev.map((x) => (x.id === id ? { ...x, kycStatus: decision, kycNotes: notes[id]?.trim() } : x))
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    }
  };

  if (!token) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppHeader />
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center p-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock className="size-5 text-primary" /> Admin Trust Portal Login
              </CardTitle>
              <CardDescription>Sign in to review provider NICs, selfies, and approve accounts.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="adm-email">Admin Email</Label>
                  <Input
                    id="adm-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@lankahelp.lk"
                    className="h-11"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="adm-pass">Password</Label>
                  <Input
                    id="adm-pass"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-11"
                  />
                </div>
                <Button type="submit" className="h-11 w-full" disabled={loggingIn}>
                  {loggingIn ? "Signing in…" : "Sign In"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold">
              <ShieldCheck className="size-5 text-primary" /> Admin KYC Review Queue
            </h1>
            <p className="text-sm text-muted-foreground">
              Inspect NIC photos, compare against the live selfie, and complete the checklist before approving.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => loadPending(token)} disabled={loading}>
              <RefreshCw className={cn("size-4", loading && "animate-spin")} /> Refresh
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                sessionStorage.removeItem(TOKEN_KEY);
                setToken(null);
              }}
            >
              <LogOut className="size-4" /> Log out
            </Button>
          </div>
        </div>

        <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
          <TabsList className="flex-wrap">
            <TabsTrigger value="OVERVIEW">Finance &amp; Overview</TabsTrigger>
            <TabsTrigger value="PAYOUTS">
              Payouts ({payouts.filter((p) => p.status === "PENDING").length})
            </TabsTrigger>
            <TabsTrigger value="PENDING_REVIEW">
              Pending ({providers.filter((p) => p.kycStatus === "PENDING_REVIEW").length})
            </TabsTrigger>
            <TabsTrigger value="VERIFIED_PRO">
              Approved ({providers.filter((p) => p.kycStatus === "VERIFIED_PRO").length})
            </TabsTrigger>
            <TabsTrigger value="ACTION_REQUIRED">
              Rejected ({providers.filter((p) => p.kycStatus === "ACTION_REQUIRED").length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {loading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Loading admin data…</p>
        ) : tab === "PAYOUTS" ? (
          <div className="space-y-3">
            {payouts.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center">
                  <Landmark className="mx-auto size-10 text-muted-foreground" />
                  <p className="mt-2 font-semibold">No payout requests yet</p>
                  <p className="text-xs text-muted-foreground">Provider CEFT withdrawal requests will appear here.</p>
                </CardContent>
              </Card>
            ) : (
              payouts.map((po) => (
                <Card key={po.id}>
                  <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <p className="font-bold">{formatLKR(po.amount)}</p>
                        <Badge
                          variant="outline"
                          className={
                            po.status === "PAID"
                              ? "border-success/40 bg-success/10 text-success"
                              : "border-warning/40 bg-warning/10 text-warning"
                          }
                        >
                          {po.status}
                        </Badge>
                      </div>
                      <p className="text-sm font-medium">
                        {po.provider?.name ?? po.providerId} {po.provider?.user?.phone ? `(+94 ${po.provider.user.phone})` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {po.bankName} · Acc: <b className="font-mono text-foreground">{po.bankAccountNo}</b> · Holder: {po.bankHolder}
                      </p>
                      {po.reference && <p className="text-xs text-success">CEFT Ref: {po.reference}</p>}
                    </div>

                    {po.status === "PENDING" && token && (
                      <div className="flex gap-2">
                        <Input
                          value={ceftRefs[po.id] ?? ""}
                          onChange={(e) => setCeftRefs((r) => ({ ...r, [po.id]: e.target.value }))}
                          placeholder="CEFT ref # (optional)"
                          className="h-10 w-40"
                        />
                        <Button
                          className="h-10 bg-success text-white hover:bg-success/90"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/payouts/${encodeURIComponent(po.id)}`, {
                                method: "PATCH",
                                headers: { Authorization: `Bearer ${token}` },
                                body: JSON.stringify({ reference: ceftRefs[po.id] }),
                              });
                              setPayouts((prev) =>
                                prev.map((x) => (x.id === po.id ? { ...x, status: "PAID", reference: ceftRefs[po.id] } : x))
                              );
                              toast.success("Marked as Paid & provider notified via SMS");
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : "Failed to update payout");
                            }
                          }}
                        >
                          <CheckCircle2 className="size-4" /> Mark Paid
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        ) : tab === "OVERVIEW" && overview ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card className="border-success/30 bg-success/5">
                <CardHeader>
                  <CardDescription className="flex items-center gap-1.5 font-medium text-foreground">
                    <TrendingUp className="size-4 text-success" /> Platform Revenue
                  </CardDescription>
                  <CardTitle className="text-2xl font-bold text-success">{formatLKR(overview.stats.platformRevenue)}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Commission {formatLKR(overview.stats.commissionEarned)} + Trust Fees {formatLKR(overview.stats.trustFeesEarned)}
                  </p>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <CardDescription className="flex items-center gap-1.5 font-medium text-foreground">
                    <Banknote className="size-4 text-primary" /> Completed Volume (GMV)
                  </CardDescription>
                  <CardTitle className="text-2xl font-bold">{formatLKR(overview.stats.gmv)}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {overview.stats.completedJobs} completed / {overview.stats.totalJobs} total jobs
                  </p>
                </CardHeader>
              </Card>
              <Card>
                <CardHeader>
                  <CardDescription className="flex items-center gap-1.5 font-medium text-foreground">
                    <Users className="size-4 text-primary" /> Providers
                  </CardDescription>
                  <CardTitle className="text-2xl font-bold">
                    {overview.stats.verifiedProviders} / {overview.stats.totalProviders}
                  </CardTitle>
                  <p className="text-xs text-muted-foreground">
                    {overview.stats.onlineProviders} online · Owed CEFT: {formatLKR(overview.stats.providerPayoutsOwed)}
                  </p>
                </CardHeader>
              </Card>
              <Card className={overview.stats.sosCount > 0 ? "border-sos/40 bg-sos/5" : ""}>
                <CardHeader>
                  <CardDescription className="flex items-center gap-1.5 font-medium text-foreground">
                    <Siren className="size-4 text-sos" /> Safety / SOS Alerts
                  </CardDescription>
                  <CardTitle className="text-2xl font-bold text-sos">{overview.stats.sosCount}</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Credit wallet float: {formatLKR(overview.stats.providerCreditTotal)}
                  </p>
                </CardHeader>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent System Jobs ({overview.recentJobs.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {overview.recentJobs.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">No jobs created yet.</p>
                ) : (
                  overview.recentJobs.map((j) => {
                    const quoteSum = j.quoteStatus === "APPROVED" ? (j.quoteItems ?? []).reduce((a, i) => a + i.amount, 0) : 0;
                    const serviceAmt = j.basePrice + j.surcharge + quoteSum;
                    const comm = Math.round(serviceAmt * 0.12);
                    const platformEarned = j.status === "COMPLETED" ? comm + j.trustFee : 0;
                    const providerNet = serviceAmt - comm;
                    return (
                      <div key={j.id} className="space-y-2 rounded-xl border p-3 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold">
                              #{j.id} · {j.service?.title ?? j.categoryId}{" "}
                              <Badge variant="secondary" className="ml-1 text-[10px]">
                                {j.status}
                              </Badge>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Provider: <b>{j.provider?.name ?? j.providerId}</b> · Customer: +94 {j.customerPhone} ·{" "}
                              {j.paymentMethod} · {new Date(j.createdAt).toLocaleString("en-LK")}
                            </p>
                            {j.landmark && <p className="text-xs text-muted-foreground">Landmark: {j.landmark}</p>}
                          </div>
                          <div className="text-right">
                            <p className="font-bold">{formatLKR(j.totalPrice + quoteSum)}</p>
                            <p className="text-[11px] text-success">
                              Platform: {j.status === "COMPLETED" ? formatLKR(platformEarned) : `est. ${formatLKR(comm + j.trustFee)}`}
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 px-3 py-2 text-xs sm:grid-cols-4">
                          <span>Service: <b>{formatLKR(serviceAmt)}</b></span>
                          <span>Trust fee: <b>{formatLKR(j.trustFee)}</b></span>
                          <span>12% Comm: <b className="text-primary">{formatLKR(comm)}</b></span>
                          <span>Provider net: <b className="text-success">{formatLKR(providerNet)}</b></span>
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">All Wallet &amp; Fee Transactions ({overview.recentTxns.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {overview.recentTxns.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">No wallet transactions yet.</p>
                ) : (
                  overview.recentTxns.map((tx) => (
                    <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm">
                      <div>
                        <p className="font-medium">
                          {tx.label}{" "}
                          <Badge variant="outline" className="ml-1 text-[10px]">
                            {tx.kind}
                          </Badge>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Provider: {tx.provider?.name ?? tx.providerId}
                          {tx.jobId ? ` · Job #${tx.jobId}` : ""} · {new Date(tx.createdAt).toLocaleString("en-LK")}
                        </p>
                      </div>
                      <span className={cn("font-semibold", tx.amount >= 0 ? "text-success" : "text-foreground")}>
                        {tx.amount >= 0 ? "+" : ""}
                        {formatLKR(tx.amount)}
                      </span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        ) : providers.filter((p) => p.kycStatus === tab).length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center">
              <CheckCircle2 className="mx-auto size-10 text-success" />
              <p className="mt-2 font-semibold">No providers in this tab</p>
              <p className="text-xs text-muted-foreground">Switch tabs above to view pending, approved, or rejected records.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {providers
              .filter((p) => p.kycStatus === tab)
              .map((p) => {
              const c = getCheck(p.id);
              const docs = [
                { label: "NIC Front", src: p.nicFrontUrl },
                { label: "NIC Back", src: p.nicBackUrl },
                { label: "Live Selfie", src: p.selfieUrl },
                { label: "Police Clearance", src: p.policeDocUrl },
              ];
              return (
                <Card key={p.id}>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">{p.name || "Unnamed Provider"}</CardTitle>
                        <CardDescription>
                          NIC: <span className="font-mono font-semibold text-foreground">{p.nic || "N/A"}</span> · Base:{" "}
                          {p.baseTown} {p.vehiclePlate ? `· Plate: ${p.vehiclePlate}` : ""}
                        </CardDescription>
                      </div>
                      <Badge variant="outline" className="border-warning/40 bg-warning/10 text-warning">
                        {p.kycStatus.replace("_", " ")}
                      </Badge>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {/* Uploaded KYC Photos */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {docs.map((d) => (
                        <div key={d.label} className="space-y-1">
                          <p className="text-xs font-medium text-muted-foreground">{d.label}</p>
                          {d.src ? (
                            <button
                              type="button"
                              onClick={() => setZoomImg({ label: `${p.name} — ${d.label}`, src: d.src! })}
                              className="group relative aspect-video w-full overflow-hidden rounded-xl border bg-muted"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={d.src} alt={d.label} className="size-full object-cover" />
                              <span className="absolute right-1.5 bottom-1.5 flex size-6 items-center justify-center rounded-full bg-black/70 text-white opacity-80 group-hover:opacity-100">
                                <ZoomIn className="size-3.5" />
                              </span>
                            </button>
                          ) : (
                            <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed text-xs text-muted-foreground">
                              Not uploaded
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Mandatory Reviewer Checklist & Actions (for Pending/Rejected) */}
                    {p.kycStatus !== "VERIFIED_PRO" ? (
                      <>
                        <div className="space-y-2 rounded-xl border bg-muted/30 p-3 text-sm">
                          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Verification Checklist
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            <label className="flex cursor-pointer items-center gap-2">
                              <input type="checkbox" checked={c.nicMatch} onChange={() => toggleCheck(p.id, "nicMatch")} className="size-4 accent-primary" />
                              <span>NIC number ({p.nic}) matches front photo</span>
                            </label>
                            <label className="flex cursor-pointer items-center gap-2">
                              <input type="checkbox" checked={c.selfieMatch} onChange={() => toggleCheck(p.id, "selfieMatch")} className="size-4 accent-primary" />
                              <span>Live selfie face matches NIC photo</span>
                            </label>
                            <label className="flex cursor-pointer items-center gap-2">
                              <input type="checkbox" checked={c.legible} onChange={() => toggleCheck(p.id, "legible")} className="size-4 accent-primary" />
                              <span>NIC front &amp; back are clear &amp; unedited</span>
                            </label>
                            <label className="flex cursor-pointer items-center gap-2">
                              <input
                                type="checkbox"
                                checked={!!policeMap[p.id]}
                                onChange={(e) => setPoliceMap((m) => ({ ...m, [p.id]: e.target.checked }))}
                                className="size-4 accent-primary"
                              />
                              <span>Grant &ldquo;Police Cleared&rdquo; badge</span>
                            </label>
                          </div>
                        </div>

                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                          <Input
                            value={notes[p.id] ?? ""}
                            onChange={(e) => setNotes((n) => ({ ...n, [p.id]: e.target.value }))}
                            placeholder="Review note / rejection reason (required if rejecting)…"
                            className="h-10 flex-1"
                          />
                          <div className="flex gap-2">
                            <Button variant="outline" className="h-10 text-destructive" onClick={() => decide(p.id, "ACTION_REQUIRED")}>
                              <XCircle className="size-4" /> Reject
                            </Button>
                            <Button
                              className="h-10 bg-success text-white hover:bg-success/90"
                              disabled={!c.nicMatch || !c.selfieMatch || !c.legible}
                              onClick={() => decide(p.id, "VERIFIED_PRO")}
                            >
                              <BadgeCheck className="size-4" /> Approve
                            </Button>
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-success/5 p-3 text-xs">
                        <span className="font-medium text-success">
                          Verified Provider · Rating: {p.rating} · Jobs Done: {p.jobsDone} ·{" "}
                          {p.online ? "Currently Online" : "Offline"}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-destructive"
                          onClick={() => {
                            setNotes((n) => ({ ...n, [p.id]: n[p.id] || "Verification revoked by admin" }));
                            decide(p.id, "ACTION_REQUIRED");
                          }}
                        >
                          Revoke Verification
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <ShieldAlert className="size-3.5" /> Protected by signed admin session token. Configure `ADMIN_EMAIL` &amp; `ADMIN_PASSWORD` in backend `.env`.
        </p>
      </main>

      <Dialog open={!!zoomImg} onOpenChange={(o) => !o && setZoomImg(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{zoomImg?.label}</DialogTitle>
          </DialogHeader>
          {zoomImg && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={zoomImg.src} alt={zoomImg.label} className="max-h-[75dvh] w-full rounded-xl object-contain" />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
