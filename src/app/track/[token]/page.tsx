"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Car, Phone, ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { JobSteps, STATUS_LABEL } from "@/components/job-steps";
import { MapView } from "@/components/map/map-view";
import { TrustBadges } from "@/components/trust-badges";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch, getSocket, mapJob, mapProvider, type BackendJob } from "@/lib/api";
import { getProvider } from "@/lib/mock-data";
import { etaMinutes, haversineKm } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import { useLiveRoute } from "@/lib/use-live-route";
import type { Job, Provider } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function PublicTrackPage() {
  const { token } = useParams<{ token: string }>();
  const store = useStore();
  const [apiJob, setApiJob] = useState<Job | undefined>(undefined);
  const [apiProvider, setApiProvider] = useState<Provider | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<BackendJob>(`/api/jobs/track/${encodeURIComponent(token)}`)
      .then((res) => {
        if (!active) return;
        setApiJob(mapJob(res));
        if (res.provider) setApiProvider(mapProvider(res.provider));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!apiJob?.id) return;
    const sock = getSocket();
    sock.emit("join:job", apiJob.id);
    const onGps = (p: { jobId: string; lat: number; lng: number }) => {
      if (p.jobId === apiJob.id) setApiJob((j) => (j ? { ...j, providerLocation: { lat: p.lat, lng: p.lng } } : j));
    };
    const onStatus = (u: BackendJob) => {
      if (u.id === apiJob.id) setApiJob(mapJob(u));
    };
    sock.on("gps:location", onGps);
    sock.on("job:status", onStatus);
    return () => {
      sock.off("gps:location", onGps);
      sock.off("job:status", onStatus);
    };
  }, [apiJob?.id]);

  const job = apiJob ?? Object.values(store.jobs).find((j) => j.trackToken === token);
  const provider = apiProvider ?? (job ? getProvider(job.providerId) : undefined);
  const liveRoute = useLiveRoute(job?.providerLocation, job?.customerLocation, Boolean(job));

  if (!store.hydrated || (!apiJob && !loaded)) return <Skeleton className="m-4 h-96" />;

  if (!job || !provider) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppHeader />
        <main className="mx-auto max-w-md flex-1 p-6 text-center">
          <ShieldCheck className="mx-auto size-12 text-muted-foreground" />
          <h1 className="mt-3 text-lg font-bold">Tracking link expired or not found</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Safety tracking links are active only while a job is in progress on this device.
          </p>
          <Link href="/" className={cn(buttonVariants(), "mt-4 h-11")}>
            Open LankaHelp
          </Link>
        </main>
      </div>
    );
  }

  const d = liveRoute.distanceKm ?? haversineKm(job.providerLocation, job.customerLocation);

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader />
      <main className="flex min-h-0 flex-1 flex-col md:flex-row-reverse">
        <section className="relative h-[45dvh] shrink-0 md:h-auto md:flex-1">
          <MapView
            center={job.customerLocation}
            fitTo={[job.customerLocation, job.providerLocation]}
            markers={[{ id: "veh", position: job.providerLocation, kind: "vehicle" }]}
            userPin={{ position: job.customerLocation }}
            route={liveRoute.polyline.length > 1 ? liveRoute.polyline : [job.providerLocation, job.customerLocation]}
          />
          <Badge className="absolute top-3 left-3 z-[400] bg-primary px-3 py-1.5 text-xs">
            Read-only family safety view
          </Badge>
        </section>

        <section className="flex-1 space-y-4 overflow-y-auto p-4 md:w-[420px] md:flex-none md:border-r">
          <div className="space-y-2">
            <h1 className="text-lg font-bold">{STATUS_LABEL[job.status]}</h1>
            {job.status !== "CANCELLED" && <JobSteps status={job.status} />}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Assigned Provider</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center gap-3">
                <Avatar className="size-12">
                  <AvatarFallback className="bg-primary/10 font-bold text-primary">{provider.photo}</AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <p className="font-semibold">{provider.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {d.toFixed(1)} km away · ~{etaMinutes(d)} min
                  </p>
                  {provider.vehiclePlate && (
                    <p className="mt-1 inline-flex items-center gap-1 rounded border bg-warning/10 px-2 py-0.5 font-mono text-xs font-bold">
                      <Car className="size-3" /> {provider.vehiclePlate}
                    </p>
                  )}
                </div>
              </div>
              <TrustBadges badges={provider.badges} />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-2 text-sm">
              <p className="font-medium">Job #{job.id}</p>
              <p className="text-xs text-muted-foreground">
                Landmark: {job.landmark || "GPS pin shared"} · Customer phone: {job.customerPhone}
              </p>
              <a
                href="tel:119"
                className={cn(buttonVariants(), "mt-2 h-11 w-full bg-sos text-white hover:bg-sos/90")}
              >
                <Phone className="size-4" /> Emergency Police (119)
              </a>
            </CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}
