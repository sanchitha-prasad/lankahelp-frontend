"use client";

import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Car, Loader2, MapPin, Minus, Navigation, Plus, Search, Star } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { CategoryIcon } from "@/components/category-icon";
import { MapView } from "@/components/map/map-view";
import { TrustBadges } from "@/components/trust-badges";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useT } from "@/lib/i18n";
import { calcPrice, etaMinutes, formatLKR, haversineKm, pricingLabel } from "@/lib/pricing";
import type { LatLng } from "@/lib/types";
import { useCustomerLocation } from "@/lib/use-location";
import { useProviderById } from "@/lib/use-providers";
import { cn } from "@/lib/utils";

const MODEL_LABEL = { FIXED: "Fixed price", PER_UNIT: "Per unit", HOURLY: "Hourly", VISIT_QUOTE: "Visit fee + on-site quote" };

function ProviderProfile() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { t } = useT();
  const loc = useCustomerLocation();
  const { provider } = useProviderById(id);
  const cat = search.get("cat");

  const initial = useMemo(() => {
    if (!provider || !provider.services.length) return "";
    return (provider.services.find((s) => s.categoryId === cat) ?? provider.services[0]).id;
  }, [provider, cat]);
  const [serviceId, setServiceId] = useState(initial);
  const [qty, setQty] = useState(1);

  // PickMe-style destination picker for per-km services
  const [destQuery, setDestQuery] = useState("");
  const [destResults, setDestResults] = useState<{ id: string; label: string; lat: number; lng: number }[]>([]);
  const [dest, setDest] = useState<{ position: LatLng; label: string } | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ distanceKm: number; durationMin: number; polyline: LatLng[] } | null>(null);
  const [routing, setRouting] = useState(false);

  useEffect(() => {
    const q = destQuery.trim();
    if (q.length < 3) {
      setDestResults([]);
      return;
    }
    const tm = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as { results?: { id: string; label: string; lat: number; lng: number }[] };
        setDestResults(data.results ?? []);
      } catch {
        setDestResults([]);
      }
    }, 350);
    return () => clearTimeout(tm);
  }, [destQuery]);

  useEffect(() => {
    if (!dest) {
      setRouteInfo(null);
      return;
    }
    setRouting(true);
    fetch(
      `/api/route?fromLat=${loc.position.lat}&fromLng=${loc.position.lng}&toLat=${dest.position.lat}&toLng=${dest.position.lng}`
    )
      .then((r) => r.json())
      .then((d: { distanceKm?: number; durationMin?: number; polyline?: LatLng[] }) => {
        if (d.distanceKm && d.polyline) {
          setRouteInfo({ distanceKm: d.distanceKm, durationMin: d.durationMin ?? 5, polyline: d.polyline });
          setQty(Math.max(1, Math.round(d.distanceKm)));
        }
      })
      .catch(() => {})
      .finally(() => setRouting(false));
  }, [dest, loc.position.lat, loc.position.lng]);

  if (!provider) {
    return (
      <div className="p-8 text-center">
        Provider not found. <Link href="/" className="text-primary underline">Go home</Link>
      </div>
    );
  }

  const service = provider.services.find((s) => s.id === serviceId) ?? provider.services[0];
  if (!service) {
    return (
      <div className="flex min-h-dvh flex-col">
        <AppHeader />
        <main className="mx-auto max-w-md flex-1 p-8 text-center">
          <p className="font-semibold">{provider.name}</p>
          <p className="mt-1 text-sm text-muted-foreground">This provider hasn&apos;t added any services yet.</p>
          <Link href="/" className={cn(buttonVariants(), "mt-4 h-11")}>
            Back to map
          </Link>
        </main>
      </div>
    );
  }
  const price = calcPrice(service, qty);
  const d = haversineKm(loc.position, provider.location);
  const isKmService = service.model === "PER_UNIT" && service.unitLabel === "km";
  const needsQty = (service.model === "PER_UNIT" && !isKmService) || service.model === "HOURLY";
  const qtyLabel = service.model === "HOURLY" ? "hours" : `${service.unitLabel ?? "unit"}${qty > 1 ? "s" : ""}`;

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 pb-32 md:pb-8">
        <Button variant="ghost" className="-ml-2 h-10" onClick={() => router.back()}>
          <ArrowLeft className="size-4" /> {t("back")}
        </Button>

        <Card>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <Avatar className="size-20">
              <AvatarFallback className="bg-primary/10 text-2xl font-bold text-primary">{provider.photo}</AvatarFallback>
            </Avatar>
            <div className="flex-1 space-y-1.5">
              <h1 className="text-xl font-bold">{provider.name}</h1>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <span className="flex items-center gap-1">
                  <Star className="size-4 fill-warning text-warning" /> {provider.rating} ({provider.jobsDone} {t("jobs")})
                </span>
                <span className="flex items-center gap-1">
                  <MapPin className="size-4" /> {provider.town} · {d.toFixed(1)} km · ~{etaMinutes(d)} {t("min")}
                </span>
                {provider.vehiclePlate && (
                  <span className="flex items-center gap-1">
                    <Car className="size-4" /> {provider.vehiclePlate}
                  </span>
                )}
              </p>
              <TrustBadges badges={provider.badges} />
            </div>
          </CardContent>
          <CardContent>
            <p className="text-sm text-muted-foreground">{provider.bio}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("chooseService")}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 md:grid-cols-2">
            {provider.services.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setServiceId(s.id);
                  setQty(1);
                }}
                className={cn(
                  "flex min-h-16 items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                  s.id === service.id ? "border-primary bg-primary/5 ring-1 ring-primary" : "hover:bg-muted"
                )}
              >
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <CategoryIcon id={s.categoryId} className="size-5" />
                </span>
                <span className="flex-1">
                  <span className="block font-medium">{s.title}</span>
                  <span className="block text-sm font-semibold text-primary">{pricingLabel(s)}</span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    <Badge variant="secondary">{MODEL_LABEL[s.model]}</Badge>
                    {s.nightSurchargePct ? (
                      <Badge variant="outline" className="border-warning/40 text-warning">
                        +{s.nightSurchargePct}% night
                      </Badge>
                    ) : null}
                  </span>
                </span>
              </button>
            ))}
          </CardContent>
        </Card>

        {isKmService && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Navigation className="size-4 text-primary" /> {t("pickupDropoff")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2 text-sm">
                <div className="flex items-center gap-2 rounded-xl border bg-muted/40 px-3 py-2.5">
                  <span className="size-2.5 shrink-0 rounded-full bg-success" />
                  <span className="truncate text-xs font-medium">
                    Pickup: {loc.address ?? "Your current GPS pin"}
                  </span>
                </div>

                <div className="relative">
                  <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={destQuery}
                    onChange={(e) => setDestQuery(e.target.value)}
                    placeholder={dest ? `Drop-off: ${dest.label}` : "Search drop-off destination (e.g. Kandy, Digana)…"}
                    className="h-11 rounded-xl pl-9"
                  />
                  {destResults.length > 0 && (
                    <div className="absolute inset-x-0 top-12 z-30 max-h-48 overflow-y-auto rounded-xl border bg-popover p-1 shadow-lg">
                      {destResults.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                          onClick={() => {
                            setDest({ position: { lat: r.lat, lng: r.lng }, label: r.label });
                            setDestQuery("");
                            setDestResults([]);
                          }}
                        >
                          <MapPin className="size-4 shrink-0 text-primary" />
                          <span className="truncate">{r.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="h-48 overflow-hidden rounded-xl border">
                <MapView
                  center={dest?.position ?? loc.position}
                  fitTo={dest ? [loc.position, dest.position] : undefined}
                  route={routeInfo?.polyline}
                  markers={
                    dest
                      ? [{ id: "dest", position: dest.position, kind: "provider", label: "B", tooltip: dest.label }]
                      : []
                  }
                  userPin={{
                    position: loc.position,
                    draggable: true,
                    onChange: (p) => setDest({ position: p, label: "Selected map pin" }),
                  }}
                />
              </div>

              {routing ? (
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" /> Calculating road distance…
                </p>
              ) : routeInfo ? (
                <div className="flex items-center justify-between rounded-xl bg-primary/10 px-3 py-2 text-sm">
                  <span className="font-medium text-primary">
                    Road distance: <b>{routeInfo.distanceKm} km</b> (~{routeInfo.durationMin} min)
                  </span>
                  <span className="text-xs text-muted-foreground">Billed as {qty} km</span>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Search your drop-off place above or tap the map to auto-calculate km (like PickMe).
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {needsQty && (
          <Card>
            <CardContent className="flex items-center justify-between gap-4">
              <div>
                <p className="font-medium">How many {qtyLabel}?</p>
                <p className="text-xs text-muted-foreground">
                  {service.model === "HOURLY" && service.minHours ? `Minimum ${service.minHours} hours` : "Estimate – final count confirmed on-site"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon-lg" className="size-11" onClick={() => setQty((q) => Math.max(1, q - 1))}>
                  <Minus />
                </Button>
                <span className="w-10 text-center text-lg font-bold">{qty}</span>
                <Button variant="outline" size="icon-lg" className="size-11" onClick={() => setQty((q) => q + 1)}>
                  <Plus />
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      {/* Sticky CTA */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-4 backdrop-blur md:static md:mx-auto md:w-full md:max-w-3xl md:border-0 md:bg-transparent md:px-4 md:pt-0">
        <div className="flex items-center gap-3">
          <div className="flex-1">
            <p className="text-xs text-muted-foreground">
              {service.model === "VISIT_QUOTE" ? t("upfrontVisitFee") : t("estimatedTotal")}
            </p>
            <p className="text-xl font-bold">{formatLKR(price.total)}</p>
          </div>
          <Link
            href={`/checkout?provider=${provider.id}&service=${service.id}&qty=${qty}`}
            className={cn(buttonVariants({ size: "lg" }), "h-12 px-6 text-base", !provider.online && "pointer-events-none opacity-50")}
          >
            {provider.online ? t("continue") : t("offline")}
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <ProviderProfile />
    </Suspense>
  );
}
