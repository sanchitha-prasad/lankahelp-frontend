"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ShieldCheck, UserCog } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { apiFetch, mapKycStatus, mapService, type BackendProvider } from "@/lib/api";
import { IS_DEMO } from "@/lib/config";
import { useT } from "@/lib/i18n";
import { validateSLPhone } from "@/lib/pricing";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export default function ProviderLoginPage() {
  const { t } = useT();
  const router = useRouter();
  const { provider, updateProvider } = useStore();

  const [phone, setPhone] = useState(provider.phone || "77 234 5678");
  const [otpSent, setOtpSent] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const tm = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(tm);
  }, [cooldown]);

  const sendOtp = async () => {
    if (!validateSLPhone(phone)) {
      toast.error("Enter a valid Sri Lankan mobile number (e.g. 077 234 5678)");
      return;
    }
    try {
      const res = await apiFetch<{ ok: boolean; devOtp?: string }>("/api/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ phone, role: "PROVIDER" }),
      });
      setOtpSent(res.devOtp ?? "SENT");
      setOtp("");
      setCooldown(60);
      if (res.devOtp) toast.info(`Test Mode OTP: ${res.devOtp}`, { duration: 10000 });
      else toast.info("OTP sent via SMS");
    } catch (err) {
      if (IS_DEMO) {
        const code = String(Math.floor(1000 + Math.random() * 9000));
        setOtpSent(code);
        setOtp("");
        setCooldown(60);
        toast.info(`Offline demo OTP: ${code}`, { duration: 10000 });
      } else {
        toast.error(err instanceof Error ? err.message : "Failed to send OTP");
      }
    }
  };

  const verify = async (val: string) => {
    setOtp(val);
    if (val.length === 4) {
      try {
        const res = await apiFetch<{ ok: boolean; user: { phone: string }; provider: BackendProvider }>("/api/auth/otp/verify", {
          method: "POST",
          body: JSON.stringify({ phone, otp: val, role: "PROVIDER" }),
        });
        const p = res.provider;
        updateProvider({
          id: p.id,
          loggedIn: true,
          phone: res.user.phone,
          name: p.name,
          bio: p.bio,
          nic: p.nic ?? "",
          vehiclePlate: p.vehiclePlate ?? "",
          kycStatus: mapKycStatus(p.kycStatus),
          online: p.online,
          baseTown: p.baseTown,
          baseLocation: { lat: p.baseLat, lng: p.baseLng },
          radiusKm: p.radiusKm,
          services: (p.services ?? []).map(mapService),
        });
        toast.success(p.kycStatus === "NOT_STARTED" ? "New number verified — complete KYC" : "Welcome back!");
        router.push(p.kycStatus === "NOT_STARTED" ? "/provider/onboarding" : "/provider/dashboard");
      } catch (err) {
        if (otpSent && otpSent !== "SENT" && val === otpSent) {
          const cleanNew = phone.replace(/\D/g, "");
          const cleanPrev = provider.phone.replace(/\D/g, "");
          const isNewNumber = !cleanPrev || cleanNew !== cleanPrev;
          if (isNewNumber) {
            updateProvider({
              id: undefined,
              loggedIn: true,
              phone,
              name: "",
              bio: "",
              avatarUrl: undefined,
              nic: "",
              vehiclePlate: "",
              emergencyContact: "",
              bankAccount: { bank: "", accountNo: "", holder: "" },
              kycStatus: "NOT_STARTED",
              online: false,
              services: [],
            });
            router.push("/provider/onboarding");
          } else {
            updateProvider({ loggedIn: true, phone });
            router.push(provider.kycStatus === "NOT_STARTED" ? "/provider/onboarding" : "/provider/dashboard");
          }
        } else {
          toast.error(err instanceof Error ? err.message : "Incorrect OTP");
        }
      }
    }
  };

  const instantDemo = async () => {
    try {
      const p = await apiFetch<BackendProvider>("/api/providers/p1");
      updateProvider({
        id: p.id,
        loggedIn: true,
        phone: "771000001",
        name: p.name,
        bio: p.bio,
        nic: p.nic ?? "199012345678",
        vehiclePlate: p.vehiclePlate ?? "WP CAB-4521",
        kycStatus: mapKycStatus(p.kycStatus),
        online: true,
        baseTown: p.baseTown,
        baseLocation: { lat: p.baseLat, lng: p.baseLng },
        radiusKm: p.radiusKm,
        services: (p.services ?? []).map(mapService),
      });
    } catch {
      updateProvider({
        id: "p1",
        loggedIn: true,
        phone: "77 234 5678",
        name: "Nimal Perera",
        nic: "199012345678",
        vehiclePlate: "WP CAB-4521",
        kycStatus: "VERIFIED_PRO",
        online: true,
      });
    }
    toast.success("Signed in as Verified Demo Provider");
    router.push("/provider/dashboard");
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-4">
        <Link href="/" className={cn(buttonVariants({ variant: "ghost" }), "-ml-2 h-10 self-start")}>
          <ArrowLeft className="size-4" /> Back to Customer Map
        </Link>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCog className="size-5 text-primary" /> {t("providerLogin")}
            </CardTitle>
            <CardDescription>
              Log in to create your services, set your own prices, go online, and accept local jobs.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="p-phone">{t("phoneNumber")}</Label>
              <div className="flex gap-2">
                <span className="flex h-12 items-center rounded-lg border bg-muted px-3 text-sm font-medium">+94</span>
                <Input
                  id="p-phone"
                  inputMode="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-12 text-base"
                />
                <Button className="h-12 px-4" disabled={cooldown > 0} onClick={sendOtp}>
                  {cooldown > 0 ? `Resend (${cooldown}s)` : otpSent ? "Resend" : t("sendOtp")}
                </Button>
              </div>
            </div>

            {otpSent && (
              <div className="space-y-2">
                <Label>Enter 4-digit OTP</Label>
                <InputOTP maxLength={4} value={otp} onChange={verify}>
                  <InputOTPGroup>
                    {[0, 1, 2, 3].map((i) => (
                      <InputOTPSlot key={i} index={i} className="size-12 text-lg" />
                    ))}
                  </InputOTPGroup>
                </InputOTP>
              </div>
            )}

            {IS_DEMO && (
              <div className="border-t pt-4">
                <Button variant="secondary" className="h-12 w-full" onClick={instantDemo}>
                  <ShieldCheck className="size-4 text-success" /> 1-Tap Demo Login (Verified Pro)
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
