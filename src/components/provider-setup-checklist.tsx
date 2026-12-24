"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, Circle, Clock, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { ProviderAccount } from "@/lib/types";
import { cn } from "@/lib/utils";

type Step = {
  id: string;
  title: string;
  hint: string;
  done: boolean;
  pending?: boolean;
  href: string;
  cta: string;
};

export function ProviderSetupChecklist({ provider }: { provider: ProviderAccount }) {
  const kycDone = provider.kycStatus === "VERIFIED_PRO";
  const kycPending = provider.kycStatus === "PENDING_REVIEW";
  const servicesDone = provider.services.length > 0;
  const profileDone = Boolean(provider.name?.trim() && provider.baseTown?.trim());
  const bankDone = Boolean(provider.bankAccount?.bank?.trim() && provider.bankAccount?.accountNo?.trim());

  const steps: Step[] = [
    {
      id: "kyc",
      title: "Identity Verification (KYC)",
      hint: kycDone
        ? "Verified Pro badge active."
        : kycPending
          ? "Submitted — waiting for admin approval."
          : "Upload your Sri Lankan NIC & live selfie.",
      done: kycDone,
      pending: kycPending,
      href: "/provider/onboarding",
      cta: kycPending ? "View status" : "Verify NIC",
    },
    {
      id: "services",
      title: "Add at least 1 service & price",
      hint: servicesDone
        ? `${provider.services.length} service(s) live for customers.`
        : "Customers cannot pick or book you until you add a service.",
      done: servicesDone,
      href: "/provider/services",
      cta: "Add service",
    },
    {
      id: "profile",
      title: "Profile & base location",
      hint: profileDone
        ? `${provider.name} · ${provider.baseTown} (${provider.radiusKm} km)`
        : "Add your display name, bio, and service area.",
      done: profileDone,
      href: "/provider/profile",
      cta: "Edit profile",
    },
    {
      id: "bank",
      title: "Payment & CEFT bank details",
      hint: bankDone
        ? `${provider.bankAccount?.bank} (${provider.bankAccount?.accountNo})`
        : "Add your Sri Lankan bank account to receive payouts.",
      done: bankDone,
      href: "/provider/profile",
      cta: "Add bank",
    },
  ];

  const completed = steps.filter((s) => s.done).length;
  const pct = Math.round((completed / steps.length) * 100);
  const allDone = completed === steps.length;

  return (
    <Card className={cn("overflow-hidden transition-all duration-300", allDone ? "border-success/40 bg-success/5" : "border-primary/30")}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className={cn("size-4", allDone ? "text-success" : "text-primary")} />
              {allDone ? "Setup Complete — Ready to Earn!" : "Complete Your Provider Setup"}
            </CardTitle>
            <CardDescription>
              {allDone
                ? "All checks passed. Keep your status Online to receive local job requests."
                : `${completed} of ${steps.length} steps completed — finish these so customers can find and book you.`}
            </CardDescription>
          </div>
          <Badge
            variant="outline"
            className={cn(
              "px-2.5 py-0.5 font-semibold transition-colors",
              allDone ? "border-success/40 bg-success/15 text-success" : "border-primary/30 bg-primary/10 text-primary"
            )}
          >
            {pct}%
          </Badge>
        </div>
        <Progress value={pct} className="mt-2 h-2 transition-all duration-500" />
      </CardHeader>

      <CardContent className="grid gap-2 sm:grid-cols-2">
        {steps.map((s) => (
          <div
            key={s.id}
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border p-3 transition-all duration-300",
              s.done
                ? "border-success/30 bg-success/5"
                : s.pending
                  ? "border-warning/40 bg-warning/5"
                  : "bg-background hover:border-primary/40"
            )}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              {s.done ? (
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success animate-in zoom-in-75 duration-300" />
              ) : s.pending ? (
                <Clock className="mt-0.5 size-5 shrink-0 animate-pulse text-warning" />
              ) : (
                <Circle className="mt-0.5 size-5 shrink-0 animate-pulse text-primary/60" />
              )}
              <div className="min-w-0">
                <p className={cn("truncate text-sm font-semibold", s.done && "text-success")}>{s.title}</p>
                <p className="line-clamp-2 text-[11px] text-muted-foreground">{s.hint}</p>
              </div>
            </div>

            {!s.done && (
              <Link
                href={s.href}
                className={cn(buttonVariants({ variant: s.pending ? "outline" : "default", size: "sm" }), "h-8 shrink-0 px-2.5 text-xs")}
              >
                {s.cta} <ArrowRight className="size-3" />
              </Link>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
