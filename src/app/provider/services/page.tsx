"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Moon, Plus, Trash2, Wrench } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { CategoryIcon } from "@/components/category-icon";
import { ProviderNav } from "@/components/provider-nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiFetch, mapService, type BackendService } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { BENCHMARKS, CATEGORIES } from "@/lib/mock-data";
import { COMMISSION_RATE, formatLKR, pricingLabel, randomId } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import type { CategoryId, PricingModel, Service } from "@/lib/types";
import { cn } from "@/lib/utils";

const MODELS: { id: PricingModel; title: string; desc: string }[] = [
  { id: "FIXED", title: "Fixed Price", desc: "One flat LKR price for the job." },
  { id: "PER_UNIT", title: "Per-Unit / km", desc: "Charge per item, tree, or km." },
  { id: "HOURLY", title: "Hourly Rate", desc: "Charge per hour worked." },
  { id: "VISIT_QUOTE", title: "Visit Fee + Quote", desc: "Small visit fee; final quote on-site." },
];

const QUICK_JOBS: { title: string; cat: CategoryId; model: PricingModel; price: string; unit?: string }[] = [
  { title: "Battery jump-start", cat: "roadside", model: "FIXED", price: "2500" },
  { title: "Coconut plucking", cat: "coconut", model: "PER_UNIT", price: "500", unit: "tree" },
  { title: "Three-wheeler hire", cat: "transport", model: "PER_UNIT", price: "120", unit: "km" },
  { title: "Plumbing repair", cat: "plumber", model: "VISIT_QUOTE", price: "1000" },
  { title: "Chair / furniture repair", cat: "furniture", model: "VISIT_QUOTE", price: "800" },
  { title: "AC / Fridge repair", cat: "custom", model: "VISIT_QUOTE", price: "1500" },
  { title: "Grass cutting / garden", cat: "custom", model: "HOURLY", price: "1200" },
  { title: "Vehicle inspection / sale", cat: "vehicle_sale", model: "FIXED", price: "3000" },
];

export default function ProviderServicesPage() {
  const { t } = useT();
  const { provider, upsertService, removeService } = useStore();

  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState<CategoryId>("custom");
  const [model, setModel] = useState<PricingModel>("FIXED");
  const [price, setPrice] = useState("1500");
  const [baseFee, setBaseFee] = useState("0");
  const [unitLabel, setUnitLabel] = useState("item");
  const [minHours, setMinHours] = useState("1");
  const [nightPct, setNightPct] = useState("0");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const allCats: CategoryId[] = [...CATEGORIES.map((c) => c.id), "custom"];

  const draft: Service = {
    id: "preview",
    categoryId,
    title: title.trim() || "Your service name",
    model,
    price: Number(price) || 0,
    baseFee: model === "PER_UNIT" ? Number(baseFee) || 0 : undefined,
    unitLabel: model === "PER_UNIT" ? unitLabel.trim() || "unit" : undefined,
    minHours: model === "HOURLY" ? Number(minHours) || 1 : undefined,
    nightSurchargePct: Number(nightPct) || 0,
  };

  const bench = BENCHMARKS[categoryId];

  const applyPreset = (q: (typeof QUICK_JOBS)[number]) => {
    setTitle(q.title);
    setCategoryId(q.cat);
    setModel(q.model);
    setPrice(q.price);
    setUnitLabel(q.unit ?? "item");
    setBaseFee("0");
  };

  const handleAdd = async () => {
    if (title.trim().length < 2) return toast.error("Enter a job or service name");
    if (draft.price <= 0) return toast.error("Enter a valid price above LKR 0");
    if (provider.id) {
      try {
        const created = await apiFetch<BackendService>("/api/providers/me/services", {
          method: "POST",
          body: JSON.stringify({
            providerId: provider.id,
            categoryId: draft.categoryId,
            title: draft.title,
            model: draft.model,
            price: draft.price,
            baseFee: draft.baseFee,
            unitLabel: draft.unitLabel,
            minHours: draft.minHours,
            nightSurchargePct: draft.nightSurchargePct,
          }),
        });
        upsertService(mapService(created));
        setTitle("");
        toast.success("Service saved to database");
        return;
      } catch {}
    }
    upsertService({ ...draft, id: randomId("SVC") });
    setTitle("");
    toast.success("Service added to your profile");
  };

  const handleDelete = async (id: string) => {
    if (provider.id) {
      await apiFetch(`/api/providers/me/services/${id}`, { method: "DELETE" }).catch(() => {});
    }
    removeService(id);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader mode="provider" />
      <div className="flex flex-1">
        <ProviderNav />
        <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 p-4 pb-24 md:pb-8">
          <div>
            <h1 className="text-xl font-bold">{t("myServices")} &amp; Pricing</h1>
            <p className="text-sm text-muted-foreground">Add any job you do and choose how customers pay.</p>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Plus className="size-4 text-primary" /> {t("addService")}
                </CardTitle>
                <CardDescription>Type any job name—or tap a common example below.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Quick examples */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_JOBS.map((q) => (
                    <button
                      key={q.title}
                      type="button"
                      onClick={() => applyPreset(q)}
                      className="rounded-full border bg-muted/40 px-2.5 py-1 text-xs font-medium transition-colors hover:border-primary hover:bg-primary/10"
                    >
                      + {q.title}
                    </button>
                  ))}
                </div>

                {/* Job Name + Optional Category */}
                <div className="grid gap-3 sm:grid-cols-[1.3fr_1fr]">
                  <div className="space-y-1.5">
                    <Label htmlFor="svc-title">What job do you do?</Label>
                    <Input
                      id="svc-title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g. Welding gate, AC repair, Coconut plucking…"
                      className="h-11"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Category Tag</Label>
                    <Select value={categoryId} onValueChange={(v) => setCategoryId(v as CategoryId)}>
                      <SelectTrigger className="h-11 w-full">
                        <span>{categoryId === "custom" ? "Other / Any job" : t(`cat_${categoryId}`)}</span>
                      </SelectTrigger>
                      <SelectContent>
                        {allCats.map((id) => (
                          <SelectItem key={id} value={id}>
                            {id === "custom" ? "Other / Any job" : t(`cat_${id}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Pricing Model */}
                <div className="space-y-2">
                  <Label>How do you charge?</Label>
                  <RadioGroup value={model} onValueChange={(v) => setModel(v as PricingModel)} className="grid gap-2 sm:grid-cols-2">
                    {MODELS.map((m) => (
                      <label
                        key={m.id}
                        className={cn(
                          "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition-colors",
                          model === m.id ? "border-primary bg-primary/5" : "hover:bg-muted"
                        )}
                      >
                        <RadioGroupItem value={m.id} className="mt-0.5" />
                        <span>
                          <span className="block text-sm font-medium">{m.title}</span>
                          <span className="block text-[11px] text-muted-foreground">{m.desc}</span>
                        </span>
                      </label>
                    ))}
                  </RadioGroup>
                </div>

                {/* Primary Price Inputs */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="svc-price">
                      {model === "VISIT_QUOTE"
                        ? "Visit / Inspection Fee (LKR)"
                        : model === "HOURLY"
                          ? "Hourly Rate (LKR)"
                          : model === "PER_UNIT"
                            ? "Rate per Unit (LKR)"
                            : "Fixed Price (LKR)"}
                    </Label>
                    <Input id="svc-price" type="number" value={price} onChange={(e) => setPrice(e.target.value)} className="h-11" />
                  </div>

                  {model === "PER_UNIT" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="svc-unit">Unit (e.g. tree, km, chair, sq ft)</Label>
                      <Input
                        id="svc-unit"
                        value={unitLabel}
                        onChange={(e) => setUnitLabel(e.target.value)}
                        placeholder="item / tree / km"
                        className="h-11"
                      />
                    </div>
                  )}

                  {model === "HOURLY" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="svc-minh">Minimum Hours</Label>
                      <Input id="svc-minh" type="number" value={minHours} onChange={(e) => setMinHours(e.target.value)} className="h-11" />
                    </div>
                  )}
                </div>

                {/* Live Provider Net Earnings Preview */}
                {draft.price > 0 && (
                  <p className="rounded-lg bg-success/10 px-3 py-2 text-xs text-success">
                    After {Math.round(COMMISSION_RATE * 100)}% platform fee, you receive:{" "}
                    <b>{formatLKR(Math.round(draft.price * (1 - COMMISSION_RATE)))}</b>
                    {model === "PER_UNIT" ? ` / ${draft.unitLabel}` : model === "HOURLY" ? " / hr" : ""}
                  </p>
                )}

                {/* Optional Advanced Pricing */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowAdvanced((s) => !s)}
                    className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                  >
                    {showAdvanced ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                    Optional: call-out fee &amp; night surcharge
                  </button>
                  {showAdvanced && (
                    <div className="mt-2 grid gap-3 rounded-xl border bg-muted/30 p-3 sm:grid-cols-2">
                      {model === "PER_UNIT" && (
                        <div className="space-y-1.5">
                          <Label htmlFor="svc-base">Base Call-Out Fee (LKR)</Label>
                          <Input id="svc-base" type="number" value={baseFee} onChange={(e) => setBaseFee(e.target.value)} className="h-10" />
                        </div>
                      )}
                      <div className="space-y-1.5">
                        <Label htmlFor="svc-night">Night Surcharge % (9 PM – 6 AM)</Label>
                        <Input id="svc-night" type="number" value={nightPct} onChange={(e) => setNightPct(e.target.value)} className="h-10" />
                      </div>
                    </div>
                  )}
                </div>

                {bench && (
                  <p className="text-xs text-muted-foreground">
                    Typical local rate for {t(`cat_${categoryId}`)}: <b>{formatLKR(bench[0])} – {formatLKR(bench[1])}</b>
                  </p>
                )}

                <Button className="h-12 w-full text-base" onClick={handleAdd}>
                  <Plus className="size-4" /> Save Service
                </Button>
              </CardContent>
            </Card>

            {/* Live Preview + Active Services */}
            <div className="space-y-4">
              <Card className="border-primary/30 bg-primary/5">
                <CardHeader>
                  <CardTitle className="text-sm">Live Customer Preview</CardTitle>
                </CardHeader>
                <CardContent className="flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <CategoryIcon id={draft.categoryId} className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{draft.title}</p>
                    <p className="text-sm font-bold text-primary">{pricingLabel(draft)}</p>
                  </div>
                  {draft.nightSurchargePct ? (
                    <Badge variant="outline" className="border-warning/40 text-warning">
                      <Moon className="mr-1 size-3" /> +{draft.nightSurchargePct}%
                    </Badge>
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Wrench className="size-4" /> Active Services ({provider.services.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {provider.services.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      No services added yet. Add your first job on the left.
                    </p>
                  ) : (
                    provider.services.map((s) => (
                      <div key={s.id} className="flex items-center gap-3 rounded-xl border p-3">
                        <CategoryIcon id={s.categoryId} className="size-5 shrink-0 text-primary" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{s.title}</p>
                          <p className="text-xs font-semibold text-primary">{pricingLabel(s)}</p>
                        </div>
                        <Button variant="ghost" size="icon" aria-label="Delete service" onClick={() => handleDelete(s.id)}>
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
