"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, Camera, CheckCircle2, Eye, MapPin, Navigation, Plus, Send, ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { JobSteps, STATUS_LABEL } from "@/components/job-steps";
import { MapView } from "@/components/map/map-view";
import { ProviderNav } from "@/components/provider-nav";
import { SosButton } from "@/components/safety";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch, getSocket, mapJob, type BackendJob } from "@/lib/api";
import { IS_DEMO } from "@/lib/config";
import { CATEGORIES } from "@/lib/mock-data";
import { formatLKR, haversineKm } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import { useLiveRoute } from "@/lib/use-live-route";
import type { QuoteItem } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function ProviderJobPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const store = useStore();
  const job = store.jobs[id];

  const [wakeActive, setWakeActive] = useState(false);
  const [gpsState, setGpsState] = useState<"locating" | "ok" | "coarse" | "desktop" | "denied" | "error">("locating");
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsRetry, setGpsRetry] = useState(0);
  const [forceDesktopGps, setForceDesktopGps] = useState(false);
  const [mapExpanded, setMapExpanded] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [quoteItems, setQuoteItems] = useState<QuoteItem[]>([]);
  const [newItemLabel, setNewItemLabel] = useState("");
  const [newItemAmount, setNewItemAmount] = useState("");

  // Fetch job from SQL backend & subscribe to real-time Socket.IO updates
  useEffect(() => {
    apiFetch<BackendJob>(`/api/jobs/${encodeURIComponent(id)}`)
      .then((res) => store.updateJob(id, mapJob(res)))
      .catch(() => {});

    const sock = getSocket();
    sock.emit("join:job", id);
    const onStatus = (updated: BackendJob) => {
      if (updated.id === id) {
        const prev = store.jobs[id]?.status;
        store.updateJob(id, mapJob(updated));
        if (prev === "EN_ROUTE" && updated.status === "ARRIVED") {
          toast.success("Arrived within 100m! Customer has been notified automatically.");
        }
      }
    };
    const onQuote = (updated: BackendJob) => {
      if (updated.id === id) store.updateJob(id, mapJob(updated));
    };
    sock.on("job:status", onStatus);
    sock.on("job:quote", onQuote);
    return () => {
      sock.off("job:status", onStatus);
      sock.off("job:quote", onQuote);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Request Screen Wake Lock + stream real browser GPS over Socket.IO while EN_ROUTE (or IN_PROGRESS with drop-off)
  const shouldStreamGps = Boolean(job && (job.status === "EN_ROUTE" || (job.status === "IN_PROGRESS" && job.dropLocation)));
  useEffect(() => {
    if (!shouldStreamGps) return;
    let lock: WakeLockSentinel | null = null;
    if ("wakeLock" in navigator) {
      navigator.wakeLock
        .request("screen")
        .then((l) => {
          lock = l;
          setWakeActive(true);
        })
        .catch(() => setWakeActive(false));
    }
    const isMobile = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
    if (!isMobile && !forceDesktopGps) {
      setGpsState("desktop");
      return () => {
        lock?.release().catch(() => {});
        setWakeActive(false);
      };
    }

    let watchId: number | null = null;
    const sock = getSocket();
    if ("geolocation" in navigator) {
      setGpsState("locating");
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const acc = Math.round(pos.coords.accuracy);
          setGpsAccuracy(acc);
          // Ignore coarse Wi-Fi/IP fixes (> 80 m) so km & ETA stay on the confirmed starting pin
          if (pos.coords.accuracy > 80) {
            setGpsState("coarse");
            return;
          }
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setGpsState("ok");
          store.updateJob(id, { providerLocation: { lat, lng } });
          sock.emit("gps:update", { jobId: id, lat, lng });
        },
        (err) => {
          setGpsState(err.code === err.PERMISSION_DENIED ? "denied" : "error");
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
    } else {
      setGpsState("error");
    }
    return () => {
      lock?.release().catch(() => {});
      if (watchId !== null && "geolocation" in navigator) navigator.geolocation.clearWatch(watchId);
      setWakeActive(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldStreamGps, id, gpsRetry, forceDesktopGps]);

  const isEmergency = job ? (CATEGORIES.find((c) => c.id === job.categoryId)?.emergency ?? false) : true;
  const hasRideDrop = Boolean(job?.dropLocation);
  const rideTarget = job && job.status === "IN_PROGRESS" && job.dropLocation ? job.dropLocation : job?.customerLocation;
  const showMap = Boolean(job && job.status !== "COMPLETED" && job.status !== "CANCELLED" && (isEmergency || hasRideDrop || mapExpanded));
  const liveRoute = useLiveRoute(job?.providerLocation, rideTarget, showMap);

  if (!store.hydrated) return <Skeleton className="m-4 h-96" />;
  if (!job) {
    return (
      <div className="p-8 text-center">
        Job not found.{" "}
        <Link href="/provider/dashboard" className="text-primary underline">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const verifyArrivalPin = async (val: string) => {
    setPinInput(val);
    if (val.length === 4) {
      try {
        await apiFetch(`/api/jobs/${job.id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: "IN_PROGRESS", pin: val }),
        });
        store.updateJob(job.id, { status: "IN_PROGRESS" });
        setPinInput("");
        toast.success("Arrival PIN verified! Job is now IN PROGRESS.");
      } catch (err) {
        if (val === job.arrivalPin) {
          store.updateJob(job.id, { status: "IN_PROGRESS" });
          setPinInput("");
          toast.success("Arrival PIN verified! Job is now IN PROGRESS.");
        } else {
          toast.error(err instanceof Error ? err.message : `Wrong PIN (Hint for demo: ${job.arrivalPin})`);
        }
      }
    }
  };

  const verifyCompletionPin = async (val: string) => {
    setPinInput(val);
    if (val.length === 4) {
      try {
        await apiFetch(`/api/jobs/${job.id}/status`, {
          method: "PATCH",
          body: JSON.stringify({ status: "COMPLETED", pin: val }),
        });
        store.updateJob(job.id, { status: "COMPLETED" });
        store.completeJobPayout(job);
        setPinInput("");
        toast.success("Job completed! Payout added to your ledger.");
      } catch (err) {
        if (val === job.completionPin) {
          store.updateJob(job.id, { status: "COMPLETED" });
          store.completeJobPayout(job);
          setPinInput("");
          toast.success("Job completed! Payout added to your ledger.");
        } else {
          toast.error(err instanceof Error ? err.message : `Wrong PIN (Hint for demo: ${job.completionPin})`);
        }
      }
    }
  };

  const sendQuote = async () => {
    if (!quoteItems.length) return toast.error("Add at least one item");
    await apiFetch(`/api/jobs/${job.id}/quote`, {
      method: "POST",
      body: JSON.stringify({ items: quoteItems }),
    }).catch(() => {});
    store.updateJob(job.id, { quote: { items: quoteItems, status: "PENDING" } });
    toast.success("On-site quote sent to customer for approval");
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader mode="provider" />
      <div className="flex flex-1">
        <ProviderNav />
        <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 pb-24 md:pb-8">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-lg font-bold">{STATUS_LABEL[job.status]}</h1>
              <p className="text-xs text-muted-foreground">
                Job #{job.id} · Customer: +94 {job.customerPhone}
              </p>
              {job.scheduledFor && (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                  <CalendarClock className="size-3.5" /> Scheduled: {job.scheduledFor}
                </p>
              )}
            </div>
            <SosButton details={`Provider SOS on Job #${job.id}`} />
          </div>

          {job.status !== "CANCELLED" && <JobSteps status={job.status} />}

          {job.status === "EN_ROUTE" && (
            <div className="space-y-2">
              <Alert className="border-primary/40 bg-primary/5">
                <Eye className="text-primary" />
                <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {wakeActive
                      ? "Screen Wake Lock active — keeping screen awake for live GPS."
                      : "Keep this screen open while driving so live GPS updates for the customer."}
                  </span>
                  {gpsState === "ok" && (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      GPS active{gpsAccuracy !== null ? ` (±${gpsAccuracy} m)` : ""}
                    </span>
                  )}
                  {gpsState === "desktop" && (
                    <span className="flex items-center gap-2 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                      Computer mode · Using confirmed starting pin
                      <button type="button" onClick={() => setForceDesktopGps(true)} className="underline">
                        Use browser GPS
                      </button>
                    </span>
                  )}
                  {gpsState === "coarse" && (
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Using starting pin (Wi-Fi ±{gpsAccuracy ? `${gpsAccuracy} m` : ">80 m"} ignored)
                    </span>
                  )}
                  {gpsState === "locating" && (
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                      Acquiring GPS…
                    </span>
                  )}
                </AlertDescription>
              </Alert>
              {(gpsState === "denied" || gpsState === "error") && (
                <Alert variant="destructive">
                  <MapPin className="size-4" />
                  <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {gpsState === "denied"
                        ? "Location permission is blocked. Allow Location in your browser address bar so live GPS works."
                        : "Unable to read GPS right now. Turn on device Location/GPS and try again."}
                    </span>
                    <Button size="sm" variant="outline" onClick={() => setGpsRetry((n) => n + 1)}>
                      Retry GPS
                    </Button>
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}

          {(!isEmergency || hasRideDrop) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/30 p-3 text-sm">
              <div className="space-y-0.5">
                <p className="font-medium">
                  {job.status === "IN_PROGRESS" && job.dropLocation ? "Drop-off Destination" : "Pickup Location"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {job.status === "IN_PROGRESS" && job.dropLocation
                    ? job.dropAddress || `${job.dropLocation.lat.toFixed(4)}, ${job.dropLocation.lng.toFixed(4)}`
                    : job.landmark || "Pinned on map"}
                </p>
                {job.status !== "IN_PROGRESS" && job.dropLocation && (
                  <p className="text-xs text-primary">
                    Drop-off: {job.dropAddress || "Pinned"} ({haversineKm(job.customerLocation, job.dropLocation).toFixed(1)} km trip)
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${(rideTarget ?? job.customerLocation).lat},${(rideTarget ?? job.customerLocation).lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  <Navigation className="size-3.5" /> Google Maps
                </a>
                {!isEmergency && !hasRideDrop && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setMapExpanded((v) => !v)}>
                    <MapPin className="size-3.5" /> {mapExpanded ? "Hide Map" : "Show Map"}
                  </Button>
                )}
              </div>
            </div>
          )}

          {showMap && (
            <div className="relative h-52 overflow-hidden rounded-xl border">
              <MapView
                center={rideTarget ?? job.customerLocation}
                fitTo={[rideTarget ?? job.customerLocation, job.providerLocation]}
                markers={[
                  { id: "veh", position: job.providerLocation, kind: "vehicle" },
                  ...(job.status === "IN_PROGRESS" && job.dropLocation
                    ? [{ id: "pickup", position: job.customerLocation, kind: "provider" as const, tooltip: "Pickup" }]
                    : []),
                ]}
                userPin={{ position: rideTarget ?? job.customerLocation }}
                route={liveRoute.polyline.length > 1 ? liveRoute.polyline : [job.providerLocation, rideTarget ?? job.customerLocation]}
              />
              {shouldStreamGps && liveRoute.durationMin !== null && liveRoute.distanceKm !== null && (
                <div className="absolute top-2.5 left-2.5 z-[400] rounded-lg bg-background/95 px-2.5 py-1.5 text-xs font-semibold shadow">
                  {job.status === "IN_PROGRESS" && job.dropLocation ? "To Drop-off: " : "To Pickup: "}
                  {liveRoute.durationMin} min · {liveRoute.distanceKm.toFixed(1)} km
                </div>
              )}
            </div>
          )}

          {job.status === "EN_ROUTE" && (
            <div className="grid gap-2 sm:grid-cols-2">
              <a
                href={`https://www.google.com/maps/dir/?api=1&destination=${job.customerLocation.lat},${job.customerLocation.lng}`}
                target="_blank"
                rel="noreferrer"
                className={cn(buttonVariants({ variant: "outline" }), "h-12")}
              >
                <Navigation className="size-4" /> Open in Google Maps
              </a>
              <Button
                className="h-12 bg-success text-white hover:bg-success/90"
                onClick={async () => {
                  let lat = job.providerLocation.lat;
                  let lng = job.providerLocation.lng;
                  const isMobile = /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
                  if ((isMobile || forceDesktopGps) && "geolocation" in navigator) {
                    try {
                      const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
                        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 6000 })
                      );
                      if (pos.coords.accuracy <= 80) {
                        lat = pos.coords.latitude;
                        lng = pos.coords.longitude;
                      }
                    } catch {}
                  }
                  try {
                    const updated = await apiFetch<BackendJob>(`/api/jobs/${job.id}/status`, {
                      method: "PATCH",
                      body: JSON.stringify({ status: "ARRIVED", lat, lng }),
                    });
                    store.updateJob(job.id, mapJob(updated));
                    toast.success("Marked as Arrived");
                  } catch (err) {
                    const dist = haversineKm({ lat, lng }, job.customerLocation);
                    toast.error(
                      err instanceof Error
                        ? err.message
                        : `You are ${dist.toFixed(1)} km away. Move closer to mark Arrived.`
                    );
                  }
                }}
              >
                <MapPin className="size-4" /> I&apos;ve Arrived ({haversineKm(job.providerLocation, job.customerLocation).toFixed(1)} km)
              </Button>
            </div>
          )}

          {/* Arrival PIN */}
          {job.status === "ARRIVED" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <ShieldCheck className="size-5 text-primary" /> Enter Customer&apos;s 4-Digit Arrival PIN
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <InputOTP maxLength={4} value={pinInput} onChange={verifyArrivalPin}>
                  <InputOTPGroup>
                    {[0, 1, 2, 3].map((i) => (
                      <InputOTPSlot key={i} index={i} className="size-12 text-lg" />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
                {IS_DEMO && <p className="text-xs text-muted-foreground">Demo Arrival PIN: {job.arrivalPin}</p>}
              </CardContent>
            </Card>
          )}

          {/* In-Progress: Quote Builder, Photos, Completion PIN */}
          {job.status === "IN_PROGRESS" && (() => {
            const isHire = job.categoryId === "transport" || job.categoryId === "vehicle_sale";
            return (
            <>
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {isHire ? "Extra Charges (Optional)" : "On-Site Quote Builder (Optional)"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {quoteItems.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
                      <span>{it.label}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{formatLKR(it.amount)}</span>
                        <button
                          type="button"
                          onClick={() => setQuoteItems((q) => q.filter((_, i) => i !== idx))}
                          className="text-xs text-muted-foreground hover:text-destructive"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <Input
                      placeholder={isHire ? "e.g. Waiting time / Extra km / Toll" : "Item (e.g. Pipe elbow / Spare part)"}
                      value={newItemLabel}
                      onChange={(e) => setNewItemLabel(e.target.value)}
                      className="h-11"
                    />
                    <Input
                      type="number"
                      placeholder="LKR"
                      value={newItemAmount}
                      onChange={(e) => setNewItemAmount(e.target.value)}
                      className="h-11 w-28"
                    />
                    <Button
                      variant="outline"
                      className="h-11"
                      onClick={() => {
                        if (!newItemLabel.trim() || !Number(newItemAmount)) return;
                        setQuoteItems((q) => [...q, { label: newItemLabel.trim(), amount: Number(newItemAmount) }]);
                        setNewItemLabel("");
                        setNewItemAmount("");
                      }}
                    >
                      <Plus className="size-4" />
                    </Button>
                  </div>
                  {quoteItems.length > 0 && (
                    <Button variant="secondary" className="h-11 w-full" onClick={sendQuote}>
                      <Send className="size-4" /> Send {isHire ? "Extra Charge" : "Quote"} to Customer ({job.quote?.status ?? "Not sent"})
                    </Button>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">
                    {isHire ? "Completion PIN" : "Before / After Photos & Completion PIN"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {!isHire && (
                    <div className="grid grid-cols-2 gap-3">
                      {(["before", "after"] as const).map((kind) => {
                        const src = kind === "before" ? job.beforePhoto : job.afterPhoto;
                        return (
                          <label
                            key={kind}
                            className="flex h-24 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-2 border-dashed text-xs text-muted-foreground hover:bg-muted"
                          >
                            {src ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={src} alt={kind} className="size-full object-cover" />
                            ) : (
                              <>
                                <Camera className="size-5" />
                                <span className="capitalize">{kind} Photo</span>
                              </>
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  const url = URL.createObjectURL(f);
                                  store.updateJob(job.id, kind === "before" ? { beforePhoto: url } : { afterPhoto: url });
                                }
                              }}
                            />
                          </label>
                        );
                      })}
                    </div>
                  )}

                  <div className="space-y-2">
                    <Label>Enter Customer&apos;s 4-Digit Completion PIN</Label>
                    <InputOTP maxLength={4} value={pinInput} onChange={verifyCompletionPin}>
                      <InputOTPGroup>
                        {[0, 1, 2, 3].map((i) => (
                          <InputOTPSlot key={i} index={i} className="size-12 text-lg" />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                    {IS_DEMO && <p className="text-xs text-muted-foreground">Demo Completion PIN: {job.completionPin}</p>}
                  </div>
                </CardContent>
              </Card>
            </>
            );
          })()}

          {job.status === "COMPLETED" && (
            <Card className="border-success/40 bg-success/5">
              <CardContent className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="size-8 text-success" />
                  <div>
                    <p className="font-bold">Job Completed</p>
                    <p className="text-xs text-muted-foreground">Earnings recorded in your wallet ledger.</p>
                  </div>
                </div>
                <Button onClick={() => router.push("/provider/wallet")}>View Wallet</Button>
              </CardContent>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
}
