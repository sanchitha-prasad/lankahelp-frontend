"use client";

import Link from "next/link";
import { BadgeCheck, ChevronRight, Navigation, ShieldCheck, Star } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CategoryIcon } from "@/components/category-icon";
import { useT } from "@/lib/i18n";
import { etaMinutes, pricingLabel } from "@/lib/pricing";
import type { CategoryId, Provider } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProviderCard({
  provider,
  distanceKm,
  category,
  highlighted,
  onHover,
}: {
  provider: Provider;
  distanceKm: number;
  category?: CategoryId | "all";
  highlighted?: boolean;
  onHover?: () => void;
}) {
  const { t } = useT();
  const services =
    category && category !== "all" ? provider.services.filter((s) => s.categoryId === category) : provider.services;
  const shown = services.slice(0, 2);

  return (
    <Card
      onMouseEnter={onHover}
      className={cn(
        "gap-0 overflow-hidden rounded-2xl border p-3.5 transition-all hover:border-primary/40 hover:shadow-md",
        highlighted && "border-primary ring-2 ring-primary/30",
        !provider.online && "opacity-60"
      )}
    >
      {/* Top header */}
      <div className="flex items-center gap-3">
        <div className="relative shrink-0">
          <Avatar className="size-12 border">
            <AvatarFallback className="bg-primary/10 text-sm font-bold text-primary">{provider.photo}</AvatarFallback>
          </Avatar>
          <span
            className={cn(
              "absolute right-0 bottom-0 size-3 rounded-full ring-2 ring-card",
              provider.online ? "bg-success" : "bg-muted-foreground/50"
            )}
            aria-label={provider.online ? t("online") : t("offline")}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-[15px] font-semibold">{provider.name}</p>
            {provider.badges.includes("NIC_VERIFIED") && (
              <BadgeCheck className="size-4 shrink-0 text-success" aria-label={t("badge_NIC_VERIFIED")} />
            )}
            {provider.badges.includes("POLICE_CLEARED") && (
              <ShieldCheck className="size-4 shrink-0 text-primary" aria-label={t("badge_POLICE_CLEARED")} />
            )}
          </div>
          <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
            <span>{provider.town}</span>
            <span>·</span>
            <span className="flex items-center gap-1">
              <Navigation className="size-3" /> {distanceKm.toFixed(1)} km ({etaMinutes(distanceKm)} {t("min")})
            </span>
          </p>
        </div>

        <div className="shrink-0 text-right">
          <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-xs font-semibold text-warning">
            <Star className="size-3 fill-warning text-warning" /> {provider.rating}
          </span>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {provider.jobsDone} {t("jobs")}
          </p>
        </div>
      </div>

      {/* Clean service rows */}
      <div className="mt-3 space-y-1.5 rounded-xl bg-muted/40 p-2.5">
        {shown.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex min-w-0 items-center gap-2">
              <CategoryIcon id={s.categoryId} className="size-3.5 shrink-0 text-primary" />
              <span className="truncate font-medium">{s.title}</span>
            </span>
            <span className="shrink-0 font-semibold text-foreground">{pricingLabel(s)}</span>
          </div>
        ))}
        {services.length > 2 && (
          <p className="text-[11px] text-muted-foreground">+{services.length - 2} more service(s)</p>
        )}
      </div>

      {/* Action */}
      <div className="mt-3 flex items-center justify-end">
        <Link
          href={`/provider/${provider.id}${category && category !== "all" ? `?cat=${category}` : ""}`}
          className={cn(
            buttonVariants({ size: "default" }),
            "h-10 w-full justify-between rounded-xl px-4 text-sm font-semibold"
          )}
          aria-disabled={!provider.online}
        >
          <span>{provider.online ? t("select") : t("offline")}</span>
          <ChevronRight className="size-4" />
        </Link>
      </div>
    </Card>
  );
}
