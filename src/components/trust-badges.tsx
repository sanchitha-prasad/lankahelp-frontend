"use client";

import { BadgeCheck, ShieldCheck, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useT } from "@/lib/i18n";
import type { TrustBadge } from "@/lib/types";

const ICON = { NIC_VERIFIED: BadgeCheck, POLICE_CLEARED: ShieldCheck, TOP_RATED: Star } as const;

export function TrustBadges({ badges, compact }: { badges: TrustBadge[]; compact?: boolean }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap gap-1">
      {badges.map((b) => {
        const Icon = ICON[b];
        return (
          <Badge
            key={b}
            variant="outline"
            className="gap-1 border-success/30 bg-success/10 text-success"
            title={t(`badge_${b}`)}
          >
            <Icon className="size-3" />
            {!compact && t(`badge_${b}`)}
          </Badge>
        );
      })}
    </div>
  );
}
