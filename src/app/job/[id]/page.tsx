"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { CalendarClock, Car, CheckCircle2, FlaskConical, Loader2, MapPin, MessageCircle, Phone, Receipt, Star, X } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { JobSteps, STATUS_LABEL, jobTotal } from "@/components/job-steps";
import { MapView } from "@/components/map/map-view";
import { PinDisplay, ShareLinkButton, SosButton } from "@/components/safety";
import { TrustBadges } from "@/components/trust-badges";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch, getSocket, mapJob, mapProvider, mapService, type BackendJob } from "@/lib/api";
import { IS_DEMO } from "@/lib/config";
import { useT } from "@/lib/i18n";
import { CATEGORIES, getProvider } from "@/lib/mock-data";
import { etaMinutes, formatLKR, haversineKm } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import { useLiveRoute } from "@/lib/use-live-route";
import type { Job, Provider, Service } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function JobPage() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const { t } = useT();
  const store = useStore();
  const job = store.jobs[id];
  const [apiProvider, setApiProvider] = useState<Provider | undefined>(undefined);
  const [apiService, setApiService] = useState<Service | undefined>(undefined);
  const [loadedApi, setLoadedApi] = useState(false);

  const provider = apiProvider ?? (job ? getProvider(job.providerId) : undefined);
  const service = apiService ?? provider?.services.find((s) => s.id === job?.serviceId);
  const [rating, setRating] = useState(0);
  const [mapExpanded, setMapExpanded] = useState(false);
  const confirmedOrder = useRef<string | null>(null);

  // Confirm PayHere Sandbox return on localhost
  useEffect(() => {
    const order = search.get("order");
    const paid = search.get("paid");
    if (paid === "1" && order && confirmedOrder.current !== order) {
      confirmedOrder.current = order;
      apiFetch(`/api/payments/sandbox-confirm/${encodeURIComponent(order)}`, { method: "POST" })
        .then(() => toast.success("PayHere payment confirmed!"))
        .catch(() => {});
    }
  }, [search]);

  // Fetch job from SQL backend & subscribe to real-time Socket.IO updates
  useEffect(() => {
    let active = true;
    apiFetch<BackendJob>(`/api/jobs/${encodeURIComponent(id)}`)
      .then((res) => {
        if (!active) return;
        const mapped = mapJob(res);
        store.updateJob(id, mapped);
        if (res.provider) setApiProvider(mapProvider(res.provider));
        if (res.service) setApiService(mapService(res.service));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadedApi(true);
      });

    const sock = getSocket();
    sock.emit("join:job", id);
    const onStatus = (updated: BackendJob) => {
      if (updated.id === id) store.updateJob(id, mapJob(updated));
    };
    const onQuote = (updated: BackendJob) => {
      if (updated.id === id) store.updateJob(id, mapJob(updated));
    };
    const onGps = (p: { jobId: string; lat: number; lng: number }) => {
      if (p.jobId === id) store.updateJob(id, { providerLocation: { lat: p.lat, lng: p.lng } });
    };
    sock.on("job:status", onStatus);
    sock.on("job:quote", onQuote);
    sock.on("gps:location", onGps);
    return () => {
      active = false;
      sock.off("job:status", onStatus);
      sock.off("job:quote", onQuote);
      sock.off("gps:location", onGps);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Demo simulation: move provider toward customer while EN_ROUTE
  useEffect(() => {
    if (!IS_DEMO || !job || job.status !== "EN_ROUTE") return;
    const iv = setInterval(() => {
      const cur = store.jobs[id];
      if (!cur || cur.status !== "EN_ROUTE") return;
      const d = haversineKm(cur.providerLocation, cur.customerLocation);
      if (d < 0.08) return;
      const f = Math.min(1, 0.35 / d);
      store.updateJob(id, {
        providerLocation: {
          lat: cur.providerLocation.lat + (cur.customerLocation.lat - cur.providerLocation.lat) * f,
          lng: cur.providerLocation.lng + (cur.customerLocation.lng - cur.providerLocation.lng) * f,
        },
      });
    }, 2000);
    return () => clearInterval(iv);
  }, [job, id, store]);

  // Demo: auto move from ACCEPTED → EN_ROUTE
  useEffect(() => {
    if (!IS_DEMO || job?.status !== "ACCEPTED") return;
    const tm = setTimeout(() => store.updateJob(id, { status: "EN_ROUTE" }), 1500);
    return () => clearTimeout(tm);
  }, [job?.status, id, store]);

  const isEmergency = job ? (CATEGORIES.find((c) => c.id === job.categoryId)?.emergency ?? false) : true;
  const hasRideDrop = Boolean(job?.dropLocation);
  const rideTarget = job && job.status === "IN_PROGRESS" && job.dropLocation ? job.dropLocation : job?.customerLocation;
  const showMap = job ? !["COMPLETED", "CANCELLED"].includes(job.status) && (isEmergency || hasRideDrop || mapExpanded) : false;
  const liveRoute = useLiveRoute(job?.providerLocation, rideTarget, showMap);

  if (!store.hydrated || (!job && !loadedApi)) return <Skeleton className="m-4 h-96" />;
  if (!job || !provider || !service) {
    return (
      <div className="p-8 text-center">
        Job not found. <Link href="/" className="text-primary underline">Go home</Link>
      </div>
    );
  }

  const targetPos = rideTarget ?? job.customerLocation;
  const d = liveRoute.distanceKm ?? haversineKm(job.providerLocation, targetPos);
  const etaMin = liveRoute.durationMin ?? etaMinutes(d);
  const quotePending = job.quote?.status === "PENDING";

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader />
      <main className="flex min-h-0 flex-1 flex-col md:flex-row-reverse">
        {showMap && (
          <section className="relative h-[38dvh] shrink-0 md:h-auto md:flex-1">
            <MapView
              center={targetPos}
              fitTo={[targetPos, job.providerLocation]}
              markers={[
                { id: "veh", position: job.providerLocation, kind: "vehicle" },
                ...(job.status === "IN_PROGRESS" && job.dropLocation
                  ? [{ id: "pickup", position: job.customerLocation, kind: "provider" as const, tooltip: "Pickup" }]
                  : []),
              ]}
              userPin={{ position: targetPos }}
              route={liveRoute.polyline.length > 1 ? liveRoute.polyline : [job.providerLocation, targetPos]}
            />
            {(job.status === "EN_ROUTE" || (job.status === "IN_PROGRESS" && job.dropLocation)) && (
              <div className="absolute top-3 left-3 z-[400] rounded-xl bg-background/95 px-3 py-2 shadow-lg">
                <p className="text-xs text-muted-foreground">
                  {job.status === "IN_PROGRESS" && job.dropLocation ? "Trip to Drop-off" : "Pickup ETA"}
                </p>
                <p className="text-lg font-bold">
                  {etaMin} {t("min")} <span className="text-sm font-normal text-muted-foreground">· {d.toFixed(1)} km</span>
                </p>
              </div>
            )}
          </section>
        )}

        <section className={cn("min-h-0 flex-1 space-y-4 overflow-y-auto p-4", showMap ? "md:w-[440px] md:flex-none md:border-r" : "mx-auto w-full max-w-2xl")}>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-bold">{STATUS_LABEL[job.status]}</h1>
              <span className="font-mono text-xs text-muted-foreground">#{job.id}</span>
            </div>
            {(job.scheduledFor || !isEmergency) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium">
                  <CalendarClock className="size-3.5 text-primary" />
                  {job.scheduledFor ? `Scheduled: ${job.scheduledFor}` : "Urgent / Now"}
                </span>
                {!["COMPLETED", "CANCELLED"].includes(job.status) && !isEmergency && (
                  <Button type="button" variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setMapExpanded((v) => !v)}>
                    <MapPin className="size-3.5" /> {mapExpanded ? "Hide Map" : "Show Live Map"}
                  </Button>
                )}
              </div>
            )}
            {job.status !== "CANCELLED" && <JobSteps status={job.status} />}
          </div>

          {job.status === "REQUESTED" && (
            <Card>
              <CardContent className="flex items-center gap-3">
                <Loader2 className="size-6 animate-spin text-primary" />
                <p className="text-sm">
                  Sending your request to <b>{provider.name}</b>. They see your verified status and exact pin before accepting.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Provider identity */}
          <Card>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Avatar className="size-14">
                  <AvatarFallback className="bg-primary/10 text-lg font-bold text-primary">{provider.photo}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{provider.name}</p>
                  <p className="text-xs text-muted-foreground">{service.title}</p>
                  {provider.vehiclePlate && (
                    <p className="mt-1 inline-flex items-center gap-1 rounded-md border bg-warning/10 px-2 py-0.5 font-mono text-xs font-bold">
                      <Car className="size-3" /> {provider.vehiclePlate}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" size="icon-lg" className="size-11" aria-label={t("call")} onClick={() => toast.info("Calling via masked number +94 11 7xx xxxx")}>
                    <Phone />
                  </Button>
                  <Button variant="outline" size="icon-lg" className="size-11" aria-label={t("chat")} onClick={() => toast.info("In-app chat coming soon")}>
                    <MessageCircle />
                  </Button>
                </div>
              </div>
              <TrustBadges badges={provider.badges} />
              <p className="text-xs text-muted-foreground">{t("checkPhotoPlate")}</p>
            </CardContent>
          </Card>

          {["ACCEPTED", "EN_ROUTE", "ARRIVED"].includes(job.status) && <PinDisplay label={t("arrivalPin")} pin={job.arrivalPin} />}
          {job.status === "IN_PROGRESS" && <PinDisplay label={`${t("completionPin")} – give only when the work is done`} pin={job.completionPin} />}

          {job.quote && job.quote.status !== "PENDING" && (
            <p className={cn("text-sm", job.quote.status === "APPROVED" ? "text-success" : "text-destructive")}>
              On-site quote {job.quote.status.toLowerCase()}: {formatLKR(job.quote.items.reduce((a, i) => a + i.amount, 0))}
            </p>
          )}

          {showMap && (
            <div className="grid grid-cols-2 gap-2">
              <ShareLinkButton token={job.trackToken} />
              <SosButton
                jobId={job.id}
                lat={job.customerLocation.lat}
                lng={job.customerLocation.lng}
                details={`Job #${job.id}, plate ${provider.vehiclePlate ?? "N/A"}.`}
              />
            </div>
          )}

          {job.status === "CANCELLED" && (
            <Card className="border-destructive/40 bg-destructive/5">
              <CardContent className="space-y-3 text-sm">
                <p className="font-semibold text-destructive">Request cancelled or provider unavailable</p>
                <p className="text-xs text-muted-foreground">
                  {job.paymentMethod === "DIGITAL" || job.paymentMethod === "CASH_BOOKING_FEE"
                    ? "Any online payment will be refunded in full within 3–5 working days per our Refund Policy."
                    : "No charge was made."}
                </p>
                <Link href="/" className={cn(buttonVariants(), "h-11 w-full")}>
                  Find Another Provider
                </Link>
              </CardContent>
            </Card>
          )}

          {job.status === "COMPLETED" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Receipt className="size-5" /> {t("receipt")}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <Line label={service.model === "VISIT_QUOTE" ? "Visit fee" : "Service"} value={job.price.base} />
                {job.price.surcharge > 0 && <Line label="Night surcharge" value={job.price.surcharge} />}
                {job.quote?.status === "APPROVED" &&
                  job.quote.items.map((it, i) => <Line key={i} label={it.label} value={it.amount} />)}
                <Line label="Trust & safety fee" value={job.price.trustFee} />
                <Separator />
                <div className="flex justify-between font-bold">
                  <span>Total</span>
                  <span>{formatLKR(jobTotal(job))}</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Paid via {job.paymentMethod === "DIGITAL" ? "online payment" : "cash on-site"}
                </p>
                {(job.beforePhoto || job.afterPhoto) && (
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    {[job.beforePhoto, job.afterPhoto].map((src, i) =>
                      src ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={i} src={src} alt={i ? "After" : "Before"} className="aspect-video rounded-lg object-cover" />
                      ) : null
                    )}
                  </div>
                )}
                <Separator />
                <p className="font-medium">{t("rateProvider")}</p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      aria-label={`${n} stars`}
                      onClick={async () => {
                        setRating(n);
                        store.updateJob(job.id, { rating: n });
                        await apiFetch(`/api/jobs/${job.id}/rating`, {
                          method: "POST",
                          body: JSON.stringify({ rating: n }),
                        }).catch(() => {});
                        toast.success("Thanks for your review!");
                      }}
                    >
                      <Star className={cn("size-9", n <= (job.rating ?? rating) ? "fill-warning text-warning" : "text-muted-foreground/40")} />
                    </button>
                  ))}
                </div>
                <Link href="/" className={cn(buttonVariants({ variant: "outline" }), "mt-2 h-11 w-full")}>
                  {t("backToHome")}
                </Link>
              </CardContent>
            </Card>
          )}

          {["REQUESTED", "ACCEPTED", "EN_ROUTE"].includes(job.status) && (
            <Button
              variant="ghost"
              className="h-11 w-full text-destructive"
              onClick={async () => {
                await apiFetch(`/api/jobs/${job.id}/status`, {
                  method: "PATCH",
                  body: JSON.stringify({ status: "CANCELLED" }),
                }).catch(() => {});
                store.updateJob(job.id, { status: "CANCELLED" });
                toast(job.status === "EN_ROUTE" ? "Cancelled – LKR 500 travel fee applies" : "Cancelled free of charge");
              }}
            >
              <X className="size-4" /> {t("cancelRequest")}
            </Button>
          )}

          {IS_DEMO && <DemoControls job={job} />}
        </section>
      </main>

      {/* Quote approval */}
      <Dialog open={quotePending}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>On-site quote from {provider.name}</DialogTitle>
            <DialogDescription>Work starts only after you approve. The amount is held securely until completion.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 text-sm">
            {job.quote?.items.map((it, i) => <Line key={i} label={it.label} value={it.amount} />)}
            <Separator />
            <div className="flex justify-between font-bold">
              <span>Extra total</span>
              <span>{formatLKR(job.quote?.items.reduce((a, i) => a + i.amount, 0) ?? 0)}</span>
            </div>
          </div>
          <DialogFooter className="grid grid-cols-2 gap-2">
            <Button
              variant="outline"
              className="h-12"
              onClick={async () => {
                await apiFetch(`/api/jobs/${job.id}/quote`, {
                  method: "PATCH",
                  body: JSON.stringify({ decision: "DECLINED" }),
                }).catch(() => {});
                store.updateJob(job.id, { quote: { ...job.quote!, status: "DECLINED" } });
              }}
            >
              {t("decline")}
            </Button>
            <Button
              className="h-12 bg-success text-white hover:bg-success/90"
              onClick={async () => {
                await apiFetch(`/api/jobs/${job.id}/quote`, {
                  method: "PATCH",
                  body: JSON.stringify({ decision: "APPROVED" }),
                }).catch(() => {});
                store.updateJob(job.id, { quote: { ...job.quote!, status: "APPROVED" } });
              }}
            >
              <CheckCircle2 className="size-4" /> {t("approve")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Line({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span>{formatLKR(value)}</span>
    </div>
  );
}

/** Lets you click through the whole flow on one device. Remove when the backend is connected. */
function DemoControls({ job }: { job: Job }) {
  const store = useStore();
  const svc = getProvider(job.providerId)?.services.find((s) => s.id === job.serviceId);
  const patchStatus = async (status: string, pin?: string) => {
    await apiFetch(`/api/jobs/${job.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status, pin }),
    }).catch(() => {});
  };
  const actions: { label: string; run: () => void; show: boolean }[] = [
    {
      label: "Provider accepts",
      show: job.status === "REQUESTED",
      run: () => {
        patchStatus("ACCEPTED");
        store.updateJob(job.id, { status: "ACCEPTED" });
      },
    },
    {
      label: "Provider arrives",
      show: job.status === "EN_ROUTE",
      run: () => {
        patchStatus("ARRIVED");
        store.updateJob(job.id, { status: "ARRIVED", providerLocation: job.customerLocation });
      },
    },
    {
      label: "Provider enters arrival PIN",
      show: job.status === "ARRIVED",
      run: () => {
        patchStatus("IN_PROGRESS", job.arrivalPin);
        store.updateJob(job.id, { status: "IN_PROGRESS" });
      },
    },
    {
      label: "Provider sends on-site quote",
      show: job.status === "IN_PROGRESS" && svc?.model === "VISIT_QUOTE" && !job.quote,
      run: () => {
        const items = [{ label: "Spare part", amount: 1800 }, { label: "Extra labour", amount: 1500 }];
        apiFetch(`/api/jobs/${job.id}/quote`, { method: "POST", body: JSON.stringify({ items }) }).catch(() => {});
        store.updateJob(job.id, { quote: { status: "PENDING", items } });
      },
    },
    {
      label: "Provider completes (enters completion PIN)",
      show: job.status === "IN_PROGRESS" && job.quote?.status !== "PENDING",
      run: () => {
        patchStatus("COMPLETED", job.completionPin);
        store.updateJob(job.id, { status: "COMPLETED" });
        store.completeJobPayout(job);
      },
    },
  ];
  const visible = actions.filter((a) => a.show);
  if (!visible.length) return null;
  return (
    <div className="rounded-xl border border-dashed p-3">
      <p className="mb-2 flex items-center gap-1 text-xs font-medium text-muted-foreground">
        <FlaskConical className="size-3.5" /> Demo controls (simulate provider side — or open Provider mode in another tab)
      </p>
      <div className="flex flex-wrap gap-2">
        {visible.map((a) => (
          <Button key={a.label} variant="secondary" className="h-10" onClick={a.run}>
            {a.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
