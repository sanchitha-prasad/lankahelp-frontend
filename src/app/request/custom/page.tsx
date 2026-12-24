"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Camera, CheckCircle2, Clock, MapPin, Siren, Sparkles, X } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { CategoryIcon } from "@/components/category-icon";
import { MapView } from "@/components/map/map-view";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/lib/i18n";
import { CATEGORIES } from "@/lib/mock-data";
import { haversineKm } from "@/lib/pricing";
import type { CategoryId } from "@/lib/types";
import { useCustomerLocation } from "@/lib/use-location";
import { useProviders } from "@/lib/use-providers";
import { cn } from "@/lib/utils";

function CustomRequest() {
  const search = useSearchParams();
  const router = useRouter();
  const { t } = useT();
  const loc = useCustomerLocation(true);
  const { providers } = useProviders();

  const initialCat = (search.get("cat") as CategoryId) || "coconut";
  const isUrgentDefault = search.get("urgent") === "1";

  const [category, setCategory] = useState<CategoryId>(initialCat);
  const [urgent, setUrgent] = useState(isUrgentDefault);
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [desc, setDesc] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);

  useEffect(() => {
    const c = search.get("cat") as CategoryId | null;
    if (c) setCategory(c);
    if (search.get("urgent") === "1") setUrgent(true);
  }, [search]);

  const matchingProviders = providers.filter((p) => p.online && p.services.some((s) => s.categoryId === category))
    .map((p) => ({ p, d: haversineKm(loc.position, p.location) }))
    .sort((a, b) => a.d - b.d);

  const fallbackProvider =
    matchingProviders.find((m) => m.p.id === selectedProviderId)?.p ?? matchingProviders[0]?.p ?? providers[0];
  const fallbackService =
    fallbackProvider?.services.find((s) => s.categoryId === category) ?? fallbackProvider?.services[0];

  const handleSubmit = () => {
    if (!fallbackProvider || !fallbackService) {
      toast.error("No providers with services are available yet.");
      return;
    }
    if (desc.trim().length < 5) {
      toast.error("Please describe the job briefly (at least 5 characters).");
      return;
    }
    const q = new URLSearchParams({
      provider: fallbackProvider.id,
      service: fallbackService.id,
      qty: "1",
      desc: desc.trim(),
    });
    toast.success(`Matched with ${matchingProviders.length || 1} nearby provider(s)`);
    router.push(`/checkout?${q.toString()}`);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-4 p-4 pb-28 md:grid-cols-[1fr_380px] md:pb-8">
        <div className="space-y-4">
          <Button variant="ghost" className="-ml-2 h-10" onClick={() => router.back()}>
            <ArrowLeft className="size-4" /> Back
          </Button>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-5 text-primary" /> {t("postCustomJob")}
              </CardTitle>
              <CardDescription>
                For coconut cutting, broken chairs, local transport, or urgent roadside help—snap a photo and drop your pin.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Category */}
              <div className="space-y-2">
                <Label>Category</Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCategory(c.id)}
                      className={cn(
                        "flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-colors",
                        category === c.id ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"
                      )}
                    >
                      <CategoryIcon id={c.id} className="size-4 shrink-0" />
                      <span className="truncate">{t(`cat_${c.id}`)}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Urgency */}
              <div className="space-y-2">
                <Label>When do you need help?</Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUrgent(true)}
                    className={cn(
                      "flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-semibold",
                      urgent ? "border-sos bg-sos/10 text-sos" : "hover:bg-muted"
                    )}
                  >
                    <Siren className="size-4" /> Emergency Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setUrgent(false)}
                    className={cn(
                      "flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-semibold",
                      !urgent ? "border-primary bg-primary/10 text-primary" : "hover:bg-muted"
                    )}
                  >
                    <Clock className="size-4" /> Today / Flexible
                  </button>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2">
                <Label htmlFor="desc">Describe the job</Label>
                <Textarea
                  id="desc"
                  rows={3}
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="e.g. 3 tall coconut trees behind house, or Car won't start near Kadawatha exit"
                  className="text-base"
                />
              </div>

              {/* Photos */}
              <div className="space-y-2">
                <Label>Photos (optional, up to 3)</Label>
                <div className="flex flex-wrap gap-2">
                  {photos.map((src, i) => (
                    <div key={i} className="relative size-20 overflow-hidden rounded-xl border">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt={`Job photo ${i + 1}`} className="size-full object-cover" />
                      <button
                        type="button"
                        aria-label="Remove photo"
                        onClick={() => setPhotos((p) => p.filter((_, idx) => idx !== i))}
                        className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-black/70 text-white"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}
                  {photos.length < 3 && (
                    <label className="flex size-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed text-xs text-muted-foreground hover:bg-muted">
                      <Camera className="size-5" />
                      Add
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setPhotos((p) => [...p, URL.createObjectURL(f)]);
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Location confirmation & submit */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPin className="size-4 text-sos" /> Confirm GPS Pin
              </CardTitle>
              <CardDescription>Drag the red pin if needed.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="h-52 overflow-hidden rounded-xl border">
                <MapView
                  center={loc.position}
                  zoom={14}
                  userPin={{ position: loc.position, draggable: true, onChange: loc.setManual }}
                />
              </div>
              <Input
                value={loc.landmark}
                onChange={(e) => loc.setLandmark(e.target.value)}
                placeholder={t("landmark")}
                className="h-11"
              />
              <div className="space-y-2">
                {!fallbackProvider ? (
                  <p className="rounded-lg border border-dashed p-3 text-center text-xs text-muted-foreground">
                    No providers registered yet. Register a provider first in Provider Mode.
                  </p>
                ) : (
                  <>
                    <p className="text-xs font-medium text-muted-foreground">
                      {matchingProviders.length > 0
                        ? `Matched providers for ${t(`cat_${category}`)} (${matchingProviders.length}):`
                        : `No ${t(`cat_${category}`)} online — closest fallback:`}
                    </p>
                    <div className="space-y-1.5">
                      {(matchingProviders.length > 0 ? matchingProviders : [{ p: fallbackProvider, d: haversineKm(loc.position, fallbackProvider.location) }]).map(
                        ({ p, d }) => {
                          const svc = p.services.find((s) => s.categoryId === category) ?? p.services[0];
                          const active = p.id === fallbackProvider.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedProviderId(p.id)}
                              className={cn(
                                "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                                active ? "border-primary bg-primary/10" : "hover:bg-muted"
                              )}
                            >
                              <span>
                                <span className="block font-semibold">{p.name}</span>
                                <span className="text-muted-foreground">
                                  {svc?.title ?? "General service"} · {p.town}
                                </span>
                              </span>
                              <span className="flex items-center gap-1 font-medium text-success">
                                {active && <CheckCircle2 className="size-3.5" />}
                                {d.toFixed(1)} km
                              </span>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </>
                )}
              </div>
            </CardContent>
          </Card>

          <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-4 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
            <Button className="h-12 w-full text-base" disabled={!fallbackProvider || !fallbackService} onClick={handleSubmit}>
              Continue to Security Check
            </Button>
            <Link href="/" className={cn(buttonVariants({ variant: "ghost" }), "mt-1 hidden w-full md:flex")}>
              Cancel
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <CustomRequest />
    </Suspense>
  );
}
