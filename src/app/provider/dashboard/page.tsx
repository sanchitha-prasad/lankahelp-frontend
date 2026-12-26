"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, BellRing, CheckCircle2, Crosshair, MapPin, Navigation, Search, ShieldAlert, ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { CategoryIcon } from "@/components/category-icon";
import { MapView } from "@/components/map/map-view";
import { ProviderNav } from "@/components/provider-nav";
import { ProviderSetupChecklist } from "@/components/provider-setup-checklist";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { apiFetch, getSocket, mapJob, type BackendJob } from "@/lib/api";
import { IS_DEMO } from "@/lib/config";
import { useT } from "@/lib/i18n";
import { formatLKR, haversineKm, randomPin } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import type { LatLng } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function ProviderDashboardPage() {
  const { t } = useT();
  const router = useRouter();
  const { provider, jobs, updateProvider, updateJob, createJob } = useStore();
  const [alertJobId, setAlertJobId] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(60);
  const [locQuery, setLocQuery] = useState("");
  const [locResults, setLocResults] = useState<{ id: string; label: string; lat: number; lng: number }[]>([]);
  const [customerAddress, setCustomerAddress] = useState<string | null>(null);
  const [startLocation, setStartLocation] = useState<LatLng>(provider.baseLocation);
  const [pickingStart, setPickingStart] = useState(false);

  useEffect(() => {
    const q = locQuery.trim();
    if (q.length < 3) {
      setLocResults([]);
      return;
    }
    const tm = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as { results?: { id: string; label: string; lat: number; lng: number }[] };
        setLocResults(data.results ?? []);
      } catch {
        setLocResults([]);
      }
    }, 350);
    return () => clearTimeout(tm);
  }, [locQuery]);

  const saveBaseLocation = async (lat: number, lng: number, label?: string) => {
    let townName = label;
    if (!townName) {
      try {
        const r = await fetch(`/api/geocode?lat=${lat}&lng=${lng}`);
        const d = (await r.json()) as { label?: string | null };
        townName = d.label ?? `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
      } catch {
        townName = `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
      }
    }
    updateProvider({ baseTown: townName, baseLocation: { lat, lng } });
    if (provider.id) {
      await apiFetch("/api/providers/me", {
        method: "PUT",
        body: JSON.stringify({ providerId: provider.id, baseTown: townName, baseLat: lat, baseLng: lng }),
      }).catch(() => {});
    }
    toast.success(`Base location updated: ${townName}`);
  };

  const useMyGps = () => {
    if (!("geolocation" in navigator)) return toast.error("GPS not supported in this browser");
    navigator.geolocation.getCurrentPosition(
      (pos) => saveBaseLocation(pos.coords.latitude, pos.coords.longitude),
      () => toast.error("GPS permission denied — search your town or tap the map"),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const allJobs = Object.values(jobs).sort((a, b) => b.createdAt - a.createdAt);
  const requestedJob = allJobs.find((j) => j.status === "REQUESTED");
  const activeJobs = allJobs.filter((j) => !["COMPLETED", "CANCELLED"].includes(j.status));

  // Fetch provider's jobs from SQL & subscribe to real-time incoming job alerts
  useEffect(() => {
    const pid = provider.id;
    if (!pid) return;
    apiFetch<{ jobs: BackendJob[] }>(`/api/jobs/provider/${encodeURIComponent(pid)}`)
      .then((res) => {
        res.jobs?.forEach((j) => updateJob(j.id, mapJob(j)));
      })
      .catch(() => {});

    const sock = getSocket();
    sock.emit("join:provider", pid);
    const onNew = (j: BackendJob) => {
      const mapped = mapJob(j);
      updateJob(mapped.id, mapped);
      setAlertJobId(mapped.id);
      setCountdown(60);
      toast.info("New job request received!");
    };
    sock.on("job:new", onNew);
    return () => {
      sock.off("job:new", onNew);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider.id]);

  useEffect(() => {
    if (requestedJob && provider.online) {
      setAlertJobId(requestedJob.id);
      setCountdown(60);
      setStartLocation(provider.baseLocation);
      setPickingStart(false);
    }
  }, [requestedJob, provider.online, provider.baseLocation]);

  useEffect(() => {
    if (!alertJobId) return;
    const j = jobs[alertJobId];
    if (!j) return;
    setCustomerAddress(null);
    fetch(`/api/geocode?lat=${j.customerLocation.lat}&lng=${j.customerLocation.lng}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { label?: string | null } | null) => {
        if (d?.label) setCustomerAddress(d.label);
      })
      .catch(() => {});
  }, [alertJobId, jobs]);

  useEffect(() => {
    if (!alertJobId) return;
    const iv = setInterval(() => setCountdown((c) => (c <= 1 ? 0 : c - 1)), 1000);
    return () => clearInterval(iv);
  }, [alertJobId]);

  const alertJob = alertJobId ? jobs[alertJobId] : undefined;

  const simulateIncoming = () => {
    const j = createJob({
      providerId: "p1",
      serviceId: "s1",
      categoryId: "roadside",
      quantity: 1,
      customerPhone: "77 987 6543",
      customerLocation: { lat: provider.baseLocation.lat + 0.018, lng: provider.baseLocation.lng - 0.012 },
      landmark: "Near Maharagama Clock Tower",
      providerLocation: provider.baseLocation,
      status: "REQUESTED",
      arrivalPin: randomPin(),
      completionPin: randomPin(),
      price: { base: 2500, surcharge: 0, trustFee: 100, total: 2600 },
      paymentMethod: "DIGITAL",
    });
    setAlertJobId(j.id);
    setCountdown(60);
    toast.info("Demo SMS & Push Alert received!");
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader mode="provider" />
      <div className="flex flex-1">
        <ProviderNav />
        <main className="mx-auto w-full max-w-4xl flex-1 space-y-4 p-4 pb-24 md:pb-8">
          {!provider.loggedIn && (
            <Alert className="border-warning/40 bg-warning/10">
              <AlertTriangle className="text-warning" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-foreground">
                <span>You are viewing Provider Dashboard in preview mode.</span>
                <Link href="/provider/login" className={cn(buttonVariants({ size: "sm" }))}>
                  Sign In
                </Link>
              </AlertDescription>
            </Alert>
          )}

          {provider.loggedIn && provider.wallet.credit <= 0 && (
            <Alert className="border-warning/40 bg-warning/10">
              <AlertTriangle className="text-warning" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-foreground">
                <span>
                  Your <b>Cash-Job Credit</b> is empty — top up to keep receiving cash jobs (online card jobs still work).
                </span>
                <Link href="/provider/wallet" className={cn(buttonVariants({ size: "sm" }))}>
                  Top Up Wallet
                </Link>
              </AlertDescription>
            </Alert>
          )}

          <ProviderSetupChecklist provider={provider} />

          {/* Online Toggle Card */}
          <Card className={cn(provider.online ? "border-success/50 bg-success/5" : "")}>
            <CardContent className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={cn("size-3 rounded-full", provider.online ? "bg-success" : "bg-muted-foreground/40")} />
                  <h1 className="text-lg font-bold">{provider.online ? "You are Online" : "You are Offline"}</h1>
                </div>
                <p className="text-xs text-muted-foreground">
                  {provider.online
                    ? `Receiving SMS & app alerts within ${provider.radiusKm} km of ${provider.baseTown}.`
                    : "Go online to appear on the customer map and receive dispatch alerts."}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Label htmlFor="online-sw" className="font-semibold">
                  {t("goOnline")}
                </Label>
                <Switch
                  id="online-sw"
                  checked={provider.online}
                  onCheckedChange={(v) => {
                    if (v && provider.services.length === 0) {
                      toast.warning("Tip: Add at least 1 service under My services so customers can book you.");
                    }
                    if (provider.id) {
                      apiFetch("/api/providers/me", {
                        method: "PUT",
                        body: JSON.stringify({ providerId: provider.id, online: v }),
                      }).catch(() => {});
                    }
                    updateProvider({ online: v });
                    toast.success(v ? "You are now Online" : "You are now Offline");
                  }}
                />
              </div>
            </CardContent>
          </Card>

          {/* Base Town & Radius */}
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <MapPin className="size-4 text-primary" /> {t("baseTown")} & {t("serviceRadius")}
                </CardTitle>
                <CardDescription>No 24/7 GPS drain needed while waiting for jobs.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      value={locQuery}
                      onChange={(e) => setLocQuery(e.target.value)}
                      placeholder={`Current: ${provider.baseTown} (search to change…)`}
                      className="h-11 pl-9 text-sm"
                    />
                    {locResults.length > 0 && (
                      <div className="absolute inset-x-0 top-12 z-30 max-h-44 overflow-y-auto rounded-xl border bg-popover p-1 shadow-lg">
                        {locResults.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-muted"
                            onClick={() => {
                              saveBaseLocation(r.lat, r.lng, r.label);
                              setLocQuery("");
                              setLocResults([]);
                            }}
                          >
                            <MapPin className="size-3.5 shrink-0 text-primary" />
                            <span className="truncate">{r.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <Button variant="outline" className="h-11 shrink-0 px-3" onClick={useMyGps} title="Use current GPS">
                    <Crosshair className="size-4 text-primary" /> GPS
                  </Button>
                </div>

                <div className="h-36 overflow-hidden rounded-xl border">
                  <MapView
                    center={provider.baseLocation}
                    zoom={13}
                    userPin={{
                      position: provider.baseLocation,
                      draggable: true,
                      onChange: (p) => saveBaseLocation(p.lat, p.lng),
                    }}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <Label>{t("serviceRadius")}</Label>
                    <span className="font-bold text-primary">{provider.radiusKm} km</span>
                  </div>
                  <Slider
                    min={3}
                    max={35}
                    step={1}
                    value={[provider.radiusKm]}
                    onValueChange={(v) => {
                      const next = Array.isArray(v) ? v[0] : v;
                      updateProvider({ radiusKm: next });
                    }}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BellRing className="size-4 text-primary" /> Dispatch & Safety Tools
                </CardTitle>
                <CardDescription>Test an incoming emergency request with safety preview.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {IS_DEMO && (
                  <Button className="h-12 w-full" onClick={simulateIncoming}>
                    <BellRing className="size-4" /> Simulate Incoming Job Alert
                  </Button>
                )}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border p-2.5">
                    <p className="text-muted-foreground">Active Services</p>
                    <p className="text-lg font-bold">{provider.services.length}</p>
                  </div>
                  <div className="rounded-lg border p-2.5">
                    <p className="text-muted-foreground">Available Balance</p>
                    <p className="text-lg font-bold text-success">{formatLKR(provider.wallet.available)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Active & Recent Jobs */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Active & Recent Jobs ({activeJobs.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {allJobs.length === 0 ? (
                <p className="py-4 text-center text-sm text-muted-foreground">
                  No jobs yet. Click &ldquo;Simulate Incoming Job Alert&rdquo; above or book from the Customer map.
                </p>
              ) : (
                allJobs.map((j) => (
                  <div key={j.id} className="flex items-center justify-between gap-3 rounded-xl border p-3">
                    <div className="flex items-center gap-3">
                      <CategoryIcon id={j.categoryId} className="size-5 text-primary" />
                      <div>
                        <p className="text-sm font-semibold">
                          Job #{j.id} · <span className="text-primary">{j.status}</span>
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {j.landmark || "GPS Pin"} · {formatLKR(j.price.base + j.price.surcharge)}
                        </p>
                      </div>
                    </div>
                    <Link href={`/provider/job/${j.id}`} className={cn(buttonVariants({ size: "sm" }), "h-10 px-4")}>
                      Open
                    </Link>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </main>
      </div>

      {/* Incoming Job Alert Modal with Safety Preview */}
      <Dialog open={!!alertJob && alertJob.status === "REQUESTED"} onOpenChange={(o) => !o && setAlertJobId(null)}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-primary">
                <Navigation className="size-5" /> New Job Request
              </span>
              <Badge variant="outline" className="border-sos/40 text-sos">
                {countdown}s
              </Badge>
            </DialogTitle>
            <DialogDescription>Review the exact pin and customer verification before accepting.</DialogDescription>
          </DialogHeader>

          {alertJob && (
            <div className="space-y-3">
              <Progress value={(countdown / 60) * 100} />
              <div className="h-40 overflow-hidden rounded-xl border">
                {pickingStart ? (
                  <MapView
                    center={startLocation}
                    fitTo={[startLocation, alertJob.customerLocation]}
                    markers={[{ id: "cust", position: alertJob.customerLocation, kind: "customer", tooltip: "Customer" }]}
                    userPin={{ position: startLocation, draggable: true, onChange: setStartLocation }}
                  />
                ) : (
                  <MapView
                    center={alertJob.customerLocation}
                    fitTo={[startLocation, alertJob.customerLocation]}
                    markers={[{ id: "start", position: startLocation, kind: "vehicle", tooltip: "Your Start" }]}
                    userPin={{ position: alertJob.customerLocation }}
                  />
                )}
              </div>

              <div className="space-y-2 rounded-xl bg-muted/50 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{t(`cat_${alertJob.categoryId}`)}</span>
                  <span className="font-bold text-success">{formatLKR(alertJob.price.base + alertJob.price.surcharge)}</span>
                </div>
                <p className="text-xs">
                  <span className="font-medium text-muted-foreground">Customer Address: </span>
                  {customerAddress ?? (alertJob.landmark || "GPS pin dropped")}
                  {customerAddress && alertJob.landmark ? ` (${alertJob.landmark})` : ""}
                </p>
                {alertJob.dropLocation && (
                  <p className="text-xs">
                    <span className="font-medium text-muted-foreground">Drop-off Destination: </span>
                    {alertJob.dropAddress || `${alertJob.dropLocation.lat.toFixed(4)}, ${alertJob.dropLocation.lng.toFixed(4)}`}
                    {` · Trip ${haversineKm(alertJob.customerLocation, alertJob.dropLocation).toFixed(1)} km`}
                  </p>
                )}
                <p className="text-xs">
                  <span className="font-medium text-muted-foreground">Problem / Note: </span>
                  {alertJob.description || "Standard service request"}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span>
                    <span className="font-medium text-muted-foreground">When: </span>
                    {alertJob.scheduledFor || "Now (Urgent)"}
                  </span>
                  <span className="font-semibold text-primary">
                    {haversineKm(startLocation, alertJob.customerLocation).toFixed(1)} km from your start
                  </span>
                </div>

                <div className="rounded-lg border bg-background p-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <b>Your Start:</b>{" "}
                      {startLocation.lat === provider.baseLocation.lat && startLocation.lng === provider.baseLocation.lng
                        ? `Saved Workshop (${provider.baseTown})`
                        : `Custom pin (${startLocation.lat.toFixed(4)}, ${startLocation.lng.toFixed(4)})`}
                    </span>
                    <div className="flex gap-1.5">
                      <Button type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => setPickingStart((v) => !v)}>
                        <MapPin className="size-3" /> {pickingStart ? "Done Picking" : "Change Start"}
                      </Button>
                      {(startLocation.lat !== provider.baseLocation.lat || startLocation.lng !== provider.baseLocation.lng) && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() => {
                            setStartLocation(provider.baseLocation);
                            setPickingStart(false);
                          }}
                        >
                          Reset
                        </Button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Why we don&apos;t auto-use PC Wi-Fi: computer Wi-Fi/IP location can be 5–50 km off and give wrong km &amp; ETA. Confirm your workshop pin or drag the pin if departing elsewhere.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  <Badge className="bg-success/15 text-success">
                    <ShieldCheck className="mr-1 size-3" /> +94 Phone OTP Verified
                  </Badge>
                  <Badge variant="secondary">
                    {alertJob.paymentMethod === "DIGITAL"
                      ? "Card / Wallet Hold Verified"
                      : alertJob.paymentMethod === "CASH_BOOKING_FEE"
                        ? "Booking Fee Paid"
                        : "Guest NIC + Selfie Verified"}
                  </Badge>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="h-12"
              onClick={async () => {
                if (alertJob) {
                  await apiFetch(`/api/jobs/${alertJob.id}/status`, {
                    method: "PATCH",
                    body: JSON.stringify({ status: "CANCELLED" }),
                  }).catch(() => {});
                  updateJob(alertJob.id, { status: "CANCELLED" });
                }
                setAlertJobId(null);
                toast("Declined without penalty");
              }}
            >
              <ShieldAlert className="size-4" /> {t("unsafeDecline")}
            </Button>
            <Button
              className="h-12 bg-success text-white hover:bg-success/90"
              onClick={async () => {
                if (!alertJob) return;
                await apiFetch(`/api/jobs/${alertJob.id}/status`, {
                  method: "PATCH",
                  body: JSON.stringify({ status: "EN_ROUTE", lat: startLocation.lat, lng: startLocation.lng }),
                }).catch(() => {});
                updateJob(alertJob.id, { status: "EN_ROUTE", providerLocation: startLocation });
                setAlertJobId(null);
                router.push(`/provider/job/${alertJob.id}`);
              }}
            >
              <CheckCircle2 className="size-4" /> {t("acceptJob")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
