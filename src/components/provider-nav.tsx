"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgeCheck, LayoutDashboard, ShieldCheck, User, Wallet, Wrench } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useT } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function ProviderNav() {
  const path = usePathname();
  const { t } = useT();
  const { provider } = useStore();

  const items = [
    { href: "/provider/dashboard", label: t("dashboard"), Icon: LayoutDashboard },
    { href: "/provider/services", label: t("myServices"), Icon: Wrench },
    { href: "/provider/wallet", label: t("wallet"), Icon: Wallet },
    { href: "/provider/profile", label: t("profile"), Icon: User },
    { href: "/provider/onboarding", label: t("verification"), Icon: ShieldCheck },
  ];

  const initials = (provider.name || "PR")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 flex border-t bg-background/95 backdrop-blur md:static md:w-60 md:shrink-0 md:flex-col md:border-t-0 md:border-r md:p-3">
      {/* Desktop provider summary card */}
      <Link
        href="/provider/profile"
        className="mb-3 hidden items-center gap-3 rounded-xl border bg-muted/40 p-2.5 transition-colors hover:bg-muted md:flex"
      >
        <div className="relative shrink-0">
          <Avatar className="size-10 border">
            {provider.avatarUrl && <AvatarImage src={provider.avatarUrl} alt={provider.name || "Provider"} />}
            <AvatarFallback className="bg-primary/10 text-xs font-bold text-primary">{initials}</AvatarFallback>
          </Avatar>
          <span
            className={cn(
              "absolute right-0 bottom-0 size-2.5 rounded-full ring-2 ring-background",
              provider.online ? "bg-success" : "bg-muted-foreground/50"
            )}
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 truncate text-sm font-semibold">
            <span className="truncate">{provider.name || "Demo Provider"}</span>
            {provider.kycStatus === "VERIFIED_PRO" && <BadgeCheck className="size-4 shrink-0 text-success" />}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {provider.baseTown} · {provider.online ? t("online") : t("offline")}
          </p>
        </div>
      </Link>

      {items.map(({ href, label, Icon }) => {
        const active = path === href;
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-medium transition-colors md:flex-none md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:py-2.5 md:text-sm",
              active ? "text-primary md:bg-primary/10" : "text-muted-foreground hover:text-foreground md:hover:bg-muted"
            )}
          >
            <Icon className="size-5" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
