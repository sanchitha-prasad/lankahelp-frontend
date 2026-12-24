"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, BadgeCheck, Camera, CheckCircle2, Clock, FileCheck, ShieldCheck } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { ProviderNav } from "@/components/provider-nav";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch, mapKycStatus, type BackendProvider } from "@/lib/api";
import { IS_DEMO } from "@/lib/config";
import { validateNIC } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/** Compresses an uploaded image file to a small JPEG data URL so it can be stored & reviewed by Admin. */
function compressImage(file: File, maxDim = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("Canvas unavailable"));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.78));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to read image"));
    };
    img.src = url;
  });
}

export default function ProviderOnboardingPage() {
  const router = useRouter();
  const { provider, updateProvider } = useStore();

  const [name, setName] = useState(provider.name || "");
  const [nic, setNic] = useState(provider.nic || "");
  const [plate, setPlate] = useState(provider.vehiclePlate || "");
  const [nicFront, setNicFront] = useState<string | null>(null);
  const [nicBack, setNicBack] = useState<string | null>(null);
  const [selfie, setSelfie] = useState<string | null>(null);
  const [police, setPolice] = useState<string | null>(null);
  const [kycNotes, setKycNotes] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Sync latest KYC status, text fields, images & admin review notes from SQL
  useEffect(() => {
    if (!provider.id) return;
    apiFetch<BackendProvider>(`/api/providers/${encodeURIComponent(provider.id)}`)
      .then((p) => {
        updateProvider({
          kycStatus: mapKycStatus(p.kycStatus),
          name: p.name || provider.name,
          nic: p.nic ?? provider.nic,
          vehiclePlate: p.vehiclePlate ?? provider.vehiclePlate,
        });
        if (p.name) setName(p.name);
        if (p.nic) setNic(p.nic);
        if (p.vehiclePlate) setPlate(p.vehiclePlate);
        if (p.kycNotes) setKycNotes(p.kycNotes);
        if (p.nicFrontUrl) setNicFront(p.nicFrontUrl);
        if (p.nicBackUrl) setNicBack(p.nicBackUrl);
        if (p.selfieUrl) setSelfie(p.selfieUrl);
        if (p.policeDocUrl) setPolice(p.policeDocUrl);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider.id]);

  const nicCheck = validateNIC(nic);

  const submitKyc = async () => {
    if (name.trim().length < 2) return toast.error("Enter your full name");
    if (!nicCheck.valid) return toast.error("Enter a valid Sri Lankan NIC number");
    if (!nicFront || !nicBack || !selfie) return toast.error("Upload NIC front, NIC back, and a live selfie");
    setSubmitting(true);
    try {
      if (provider.id) {
        await apiFetch("/api/providers/me/kyc", {
          method: "POST",
          body: JSON.stringify({
            providerId: provider.id,
            name: name.trim(),
            nic: nic.trim().toUpperCase(),
            vehiclePlate: plate.trim().toUpperCase() || undefined,
            nicFrontUrl: nicFront,
            nicBackUrl: nicBack,
            selfieUrl: selfie,
            policeDocUrl: police ?? undefined,
          }),
        });
      }
      updateProvider({
        loggedIn: true,
        name: name.trim(),
        nic: nic.trim().toUpperCase(),
        vehiclePlate: plate.trim().toUpperCase(),
        kycStatus: "PENDING_REVIEW",
      });
      setKycNotes(null);
      toast.success("Verification submitted for admin review");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit KYC");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader mode="provider" />
      <div className="flex flex-1">
        <ProviderNav />
        <main className="mx-auto w-full max-w-3xl flex-1 space-y-4 p-4 pb-24 md:pb-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold">Provider Verification (KYC)</h1>
              <p className="text-sm text-muted-foreground">Customers see your Verified Badge before booking.</p>
            </div>
            <Badge
              variant="outline"
              className={cn(
                "px-3 py-1",
                provider.kycStatus === "VERIFIED_PRO" && "border-success/40 bg-success/10 text-success",
                provider.kycStatus === "PENDING_REVIEW" && "border-warning/40 bg-warning/10 text-warning",
                provider.kycStatus === "ACTION_REQUIRED" && "border-destructive/40 bg-destructive/10 text-destructive"
              )}
            >
              {provider.kycStatus.replace("_", " ")}
            </Badge>
          </div>

          {provider.kycStatus === "VERIFIED_PRO" && (
            <Alert className="border-success/40 bg-success/10">
              <BadgeCheck className="text-success" />
              <AlertDescription className="text-foreground">
                You are verified! You can go online and accept jobs immediately.
              </AlertDescription>
            </Alert>
          )}

          {provider.kycStatus === "ACTION_REQUIRED" && (
            <Alert className="border-destructive/40 bg-destructive/10">
              <AlertTriangle className="text-destructive" />
              <AlertDescription className="text-foreground">
                <b>Re-upload requested:</b> {kycNotes || "Please upload clearer NIC photos and a live selfie."}
              </AlertDescription>
            </Alert>
          )}

          {provider.kycStatus === "PENDING_REVIEW" && (
            <Alert className="border-warning/40 bg-warning/10">
              <Clock className="text-warning" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-foreground">
                <span>Your NIC &amp; selfie are under review by our Trust Team.</span>
                {IS_DEMO && (
                  <Button
                    size="sm"
                    className="bg-success text-white hover:bg-success/90"
                    onClick={async () => {
                      if (provider.id) {
                        await apiFetch(`/api/admin/kyc/${provider.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ decision: "VERIFIED_PRO", badges: ["NIC_VERIFIED"] }),
                        }).catch(() => {});
                      }
                      updateProvider({ kycStatus: "VERIFIED_PRO" });
                      toast.success("Demo: Admin approved your KYC!");
                      router.push("/provider/dashboard");
                    }}
                  >
                    Demo: Approve Now
                  </Button>
                )}
              </AlertDescription>
            </Alert>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-5 text-primary" /> Identity &amp; Vehicle Details
              </CardTitle>
              <CardDescription>Required to protect customers and prevent impersonation.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="k-name">Full Name (as on NIC)</Label>
                  <Input id="k-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sanchitha Prasad" className="h-12" />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="k-nic">Sri Lankan NIC Number</Label>
                  <Input
                    id="k-nic"
                    value={nic}
                    onChange={(e) => setNic(e.target.value)}
                    placeholder="199012345678 or 901234567V"
                    className="h-12 uppercase"
                  />
                  {nic.length > 0 && (
                    <p className={cn("text-xs", nicCheck.valid ? "text-success" : "text-destructive")}>
                      {nicCheck.valid ? `Valid · born ${nicCheck.birthYear} · ${nicCheck.gender}` : "Invalid NIC format"}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="k-plate">Vehicle Plate (if mobile mechanic / transport)</Label>
                <Input id="k-plate" value={plate} onChange={(e) => setPlate(e.target.value)} placeholder="e.g. WP CAB-4521" className="h-12 uppercase" />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <UploadBox label="NIC Front" preview={nicFront} onPick={setNicFront} />
                <UploadBox label="NIC Back" preview={nicBack} onPick={setNicBack} />
                <UploadBox label="Live Selfie" preview={selfie} onPick={setSelfie} capture="user" />
              </div>

              <div className="space-y-1.5">
                <Label>Police Clearance Report (Optional – unlocks Police Cleared badge)</Label>
                <label className="flex h-14 cursor-pointer items-center gap-3 rounded-xl border-2 border-dashed px-4 text-sm text-muted-foreground hover:bg-muted">
                  <FileCheck className="size-5 text-primary" />
                  <span>{police ? "Police clearance attached" : "Tap to upload certificate photo"}</span>
                  {police && <CheckCircle2 className="ml-auto size-5 text-success" />}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setPolice(await compressImage(f));
                    }}
                  />
                </label>
              </div>

              <Button className="h-12 w-full text-base" disabled={submitting} onClick={submitKyc}>
                {submitting ? "Uploading & Submitting…" : "Submit Verification"}
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}

function UploadBox({
  label,
  preview,
  onPick,
  capture = "environment",
}: {
  label: string;
  preview: string | null;
  onPick: (url: string) => void;
  capture?: "user" | "environment";
}) {
  return (
    <label className="flex h-28 cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border-2 border-dashed bg-muted/30 text-xs text-muted-foreground hover:bg-muted">
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt={label} className="size-full object-cover" />
      ) : (
        <>
          <Camera className="size-5" />
          <span>{label}</span>
        </>
      )}
      <input
        type="file"
        accept="image/*"
        capture={capture}
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) {
            try {
              onPick(await compressImage(f));
            } catch {
              toast.error("Could not process image");
            }
          }
        }}
      />
    </label>
  );
}
