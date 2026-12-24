"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Crosshair, Loader2, MapPin, PlusCircle, Search, Siren, TriangleAlert } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { CategoryIcon } from "@/components/category-icon";
import { MapView, type MapMarker } from "@/components/map/map-view";
import { ProviderCard } from "@/components/provider-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/lib/i18n";
import { CATEGORIES } from "@/lib/mock-data";
import { haversineKm, pricingLabel } from "@/lib/pricing";
import type { CategoryId } from "@/lib/types";
import { useCustomerLocation } from "@/lib/use-location";
import { useProviders } from "@/lib/use-providers";
import { cn } from "@/lib/utils";

export default function HomePage() {
  const { t } = useT();
  const router = useRouter();
  const loc = useCustomerLocation(true);
  const { providers, loading } = useProviders();
  const [category, setCategory] = useState<CategoryId | "all">("all");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [geoResults, setGeoResults] = useState<{ id: string; label: string; lat: number; lng: number }[]>([]);
  const [searchingGeo, setSearchingGeo] = useState(false);
  const [showAllPins, setShowAllPins] = useState(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setGeoResults([]);
      return;
    }
    setSearchingGeo(true);
    const tm = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
        const data = (await res.json()) as { results?: { id: string; label: string; lat: number; lng: number }[] };
        setGeoResults(data.results ?? []);
      } catch {
        setGeoResults([]);
      } finally {
        setSearchingGeo(false);
      }
    }, 350);
    return () => clearTimeout(tm);
  }, [query]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return providers.map((p) => ({ p, d: haversineKm(loc.position, p.location) }))
      .filter(({ p }) => category === "all" || p.services.some((s) => s.categoryId === category))
      .filter(
        ({ p }) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.town.toLowerCase().includes(q) ||
          p.services.some((s) => s.title.toLowerCase().includes(q) || t(`cat_${s.categoryId}`).toLowerCase().includes(q))
      )
      .sort((a, b) => Number(b.p.online) - Number(a.p.online) || a.d - b.d);
  }, [providers, loc.position, category, query, t]);

  const markers: MapMarker[] = list.map(({ p, d }) => {
    const primary =
      category !== "all" ? p.services.find((s) => s.categoryId === category) ?? p.services[0] : p.services[0];
    return {
      id: p.id,
      position: p.location,
      kind: p.online ? "provider" : "provider-offline",
      label: p.photo,
      highlighted: hovered === p.id,
      tooltip: primary ? `${primary.title} · ${pricingLabel(primary)}` : p.name,
      onClick: () => router.push(`/provider/${p.id}${category !== "all" ? `?cat=${category}` : ""}`),
    };
  });

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader />
      <main className="relative flex min-h-0 flex-1 flex-col md:flex-row-reverse">
        {/* Map */}
        <section
          className={cn(
            "relative shrink-0 transition-[height] duration-300 md:h-auto md:flex-1",
            expanded ? "h-[22dvh]" : "h-[48dvh]"
          )}
        >
          <MapView
            center={loc.position}
            zoom={13}
            fitTo={showAllPins ? [loc.position, ...providers.map((p) => p.location)] : undefined}
            markers={markers}
            userPin={{
              position: loc.position,
              draggable: true,
              onChange: (p) => {
                setShowAllPins(false);
                loc.setManual(p);
              },
            }}
          />
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[400] flex justify-between gap-2 p-3">
            <Link
              href="/request/custom?cat=roadside&urgent=1"
              className={cn(
                buttonVariants(),
                "pointer-events-auto h-11 rounded-full bg-sos px-4 font-semibold text-white shadow-lg hover:bg-sos/90"
              )}
            >
              <Siren className="size-4" /> {t("emergency")}
            </Link>
            <div className="pointer-events-auto flex items-center gap-2">
              <Button
                variant={showAllPins ? "default" : "secondary"}
                className="h-11 rounded-full px-3.5 shadow-lg"
                onClick={() => setShowAllPins((v) => !v)}
              >
                <MapPin className="size-4" />
                <span>{showAllPins ? t("myArea") : `${t("showAll")} (${providers.length})`}</span>
              </Button>
              <Button
                variant="secondary"
                className="h-11 rounded-full px-4 shadow-lg"
                onClick={() => {
                  setShowAllPins(false);
                  loc.requestGps();
                }}
              >
                {loc.status === "locating" ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Crosshair className={cn("size-4", loc.liveWatching && "text-success")} />
                )}
                <span className="hidden sm:inline">{loc.liveWatching ? t("liveGps") : t("useMyLocation")}</span>
              </Button>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-6 z-[400] hidden justify-start p-3 md:bottom-2 md:flex">
            <div className="flex items-center gap-3 rounded-full bg-background/90 px-3 py-1.5 text-[11px] shadow backdrop-blur">
              <span className="flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-success" /> {t("onlineProvider")}
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-muted-foreground/60" /> {t("offline")}
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-sos" /> {t("you")}
              </span>
            </div>
          </div>
        </section>

        {/* Panel / bottom sheet */}
        <section className="relative z-10 -mt-4 flex min-h-0 flex-1 flex-col rounded-t-2xl border-t bg-background shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.25)] md:mt-0 md:w-[420px] md:flex-none md:rounded-none md:border-t-0 md:border-r md:shadow-none lg:w-[460px]">
          <button
            className="mx-auto flex h-6 w-full items-center justify-center md:hidden"
            onClick={() => setExpanded((e) => !e)}
            aria-label={expanded ? "Collapse list" : "Expand list"}
          >
            <span className="h-1.5 w-10 rounded-full bg-muted-foreground/30" />
            {expanded ? (
              <ChevronDown className="absolute right-4 size-4 text-muted-foreground" />
            ) : (
              <ChevronUp className="absolute right-4 size-4 text-muted-foreground" />
            )}
          </button>

          <div className="space-y-3 px-4 pb-3 md:pt-4">
            <div className="relative">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setExpanded(true)}
                placeholder={t("searchPlaceholder")}
                className="h-12 rounded-xl pr-9 pl-9 text-base"
              />
              {searchingGeo && (
                <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
              )}
              {geoResults.length > 0 && (
                <div className="absolute inset-x-0 top-13 z-30 max-h-56 overflow-y-auto rounded-xl border bg-popover p-1 shadow-lg">
                  {geoResults.map((r) => (
                    <button
                      key={r.id}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm hover:bg-muted"
                      onClick={() => {
                        loc.setManual({ lat: r.lat, lng: r.lng }, r.label);
                        setQuery("");
                        setGeoResults([]);
                      }}
                    >
                      <MapPin className="size-4 shrink-0 text-primary" />
                      <span className="truncate">{r.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {loc.status === "denied" && (
              <Alert className="border-warning/40 bg-warning/10">
                <TriangleAlert className="text-warning" />
                <AlertDescription className="text-foreground">{t("gpsOff")}</AlertDescription>
              </Alert>
            )}

            <div className="flex items-center gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-xs">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  loc.liveWatching ? "animate-pulse bg-success" : "bg-sos"
                )}
              />
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                {loc.address
                  ? loc.address
                  : loc.source === "gps"
                    ? `Live GPS ±${Math.round(loc.accuracy ?? 0)} m`
                    : loc.source === "manual"
                      ? "Custom map pin"
                      : "Default: Colombo"}
              </span>
              {loc.source === "gps" && loc.accuracy && (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                    loc.accuracy > 100 ? "bg-warning/15 text-warning" : "bg-success/15 text-success"
                  )}
                  title="PC/Wi-Fi location is approximate. Search a town or tap the map to adjust."
                >
                  {loc.accuracy > 100 ? `~${Math.round(loc.accuracy)}m · Tap map` : `±${Math.round(loc.accuracy)}m`}
                </span>
              )}
            </div>

            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
              <Chip active={category === "all"} onClick={() => setCategory("all")}>
                {t("all")}
              </Chip>
              {CATEGORIES.map((c) => (
                <Chip key={c.id} active={category === c.id} onClick={() => setCategory(c.id)}>
                  <CategoryIcon id={c.id} className="size-4" />
                  {t(`cat_${c.id}`)}
                  {c.emergency && <span className="size-1.5 rounded-full bg-sos" />}
                </Chip>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-6">
            <p className="text-sm font-semibold">
              {t("nearbyProviders")} <span className="font-normal text-muted-foreground">({list.length})</span>
            </p>
            {loading ? (
              Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-32 w-full rounded-xl" />)
            ) : list.length === 0 ? (
              <div className="rounded-xl border border-dashed p-6 text-center">
                <p className="text-sm text-muted-foreground">{t("noProviders")}</p>
                <Link href="/request/custom" className={cn(buttonVariants(), "mt-3 h-11")}>
                  <PlusCircle className="size-4" /> {t("requestHelpNearby")}
                </Link>
              </div>
            ) : (
              list.map(({ p, d }) => (
                <ProviderCard
                  key={p.id}
                  provider={p}
                  distanceKm={d}
                  category={category}
                  highlighted={hovered === p.id}
                  onHover={() => setHovered(p.id)}
                />
              ))
            )}
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-6 z-[400] hidden justify-start p-3 md:bottom-2 md:flex">
            <div className="flex items-center gap-3 rounded-full bg-background/90 px-3 py-1.5 text-[11px] shadow backdrop-blur">
              <span className="flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-success" /> {t("onlineProvider")}
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-muted-foreground/60" /> {t("offline")}
              </span>
              <span className="flex items-center gap-1">
                <span className="size-2.5 rounded-full bg-sos" /> {t("you")}
              </span>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted"
      )}
    >
      {children}
    </button>
  );
}
