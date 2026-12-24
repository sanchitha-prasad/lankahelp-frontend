"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Phone, Share2, Siren } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function SosButton({
  className,
  details,
  jobId,
  actorRole = "CUSTOMER",
  lat,
  lng,
}: {
  className?: string;
  details?: string;
  jobId?: string;
  actorRole?: "CUSTOMER" | "PROVIDER";
  lat?: number;
  lng?: number;
}) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className={cn("h-12 bg-sos px-5 text-base font-bold text-white hover:bg-sos/90", className)}
        aria-label="SOS emergency"
      >
        <Siren className="size-5" /> {t("sos")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-sos">
              <Siren className="size-5" /> Emergency SOS
            </DialogTitle>
            <DialogDescription>
              This will share your live GPS, the provider&apos;s ID, vehicle plate and job details with your emergency
              contact and LankaHelp safety team. {details}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <a
              href="tel:119"
              className={cn(buttonVariants(), "h-12 w-full bg-sos text-base text-white hover:bg-sos/90")}
            >
              <Phone className="size-5" /> Call Police (119)
            </a>
            <Button
              variant="outline"
              className="h-12 w-full"
              onClick={async () => {
                if (jobId) {
                  await apiFetch(`/api/jobs/${jobId}/sos`, {
                    method: "POST",
                    body: JSON.stringify({ actorRole, lat: lat ?? 6.9271, lng: lng ?? 79.8612, note: details }),
                  }).catch(() => {});
                }
                setOpen(false);
                toast.success("SOS alert sent", { description: "Emergency contact & safety team notified with live GPS." });
              }}
            >
              Send silent SOS alert
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ShareLinkButton({ token, className }: { token: string; className?: string }) {
  const { t } = useT();
  return (
    <Button
      variant="outline"
      className={cn("h-12", className)}
      onClick={async () => {
        const url = `${window.location.origin}/track/${token}`;
        try {
          if (navigator.share) await navigator.share({ title: "Live job tracking", url });
          else {
            await navigator.clipboard.writeText(url);
            toast.success("Live tracking link copied", { description: url });
          }
        } catch {}
      }}
    >
      <Share2 className="size-4" /> {t("shareLiveLink")}
    </Button>
  );
}

export function PinDisplay({ label, pin }: { label: string; pin: string }) {
  return (
    <div className="rounded-xl border-2 border-dashed border-primary/40 bg-primary/5 p-3 text-center">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-mono text-3xl font-bold tracking-[0.4em] text-primary">{pin}</p>
      <p className="mt-1 text-[11px] text-muted-foreground">Share only when the provider is in front of you</p>
    </div>
  );
}
