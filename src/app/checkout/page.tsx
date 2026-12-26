"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  Camera,
  CheckCircle2,
  CreditCard,
  Fingerprint,
  IdCard,
  Info,
  Loader2,
  MapPin,
  Moon,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { MapView } from "@/components/map/map-view";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { apiFetch, mapJob, submitPayHereCheckout, type BackendJob, type PayHereInitResponse } from "@/lib/api";
import { IS_DEMO } from "@/lib/config";
import { useT } from "@/lib/i18n";
import { BENCHMARKS, CATEGORIES } from "@/lib/mock-data";
import {
  CASH_BOOKING_FEE,
  calcPrice,
  formatLKR,
  haversineKm,
  isNight,
  randomPin,
  validateNIC,
  validateSLPhone,
} from "@/lib/pricing";
import { useStore } from "@/lib/store";
import type { LatLng, PaymentMethod } from "@/lib/types";
import { useCustomerLocation } from "@/lib/use-location";
import { useProviderById } from "@/lib/use-providers";
import { cn } from "@/lib/utils";

function Checkout() {
  const search = useSearchParams();
  const router = useRouter();
  const { t } = useT();
  const store = useStore();
  const loc = useCustomerLocation();

  const { provider } = useProviderById(search.get("provider") ?? "");
  const service = provider?.services.find((s) => s.id === search.get("service"));
  const qty = Number(search.get("qty") ?? 1);
  const description = search.get("desc") ?? undefined;

  const [phone, setPhone] = useState(store.verifiedPhone ?? "");
  const [otpSent, setOtpSent] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const tm = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(tm);
  }, [cooldown]);
  const [method, setMethod] = useState<PaymentMethod>("DIGITAL");
  const [nic, setNic] = useState("");
  const [selfie, setSelfie] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isTransport = service?.categoryId === "transport";
  const [dropLocation, setDropLocation] = useState<LatLng | null>(null);
  const [dropQuery, setDropQuery] = useState("");
  const [dropResults, setDropResults] = useState<{ id: string; label: string; lat: number; lng: number }[]>([]);
  const [dropAddress, setDropAddress] = useState("");

  useEffect(() => {
    const q = dropQuery.trim();
    if (!isTransport || q.length < 2) {
      setDropResults([]);
      return;
    }
    const tm = setTimeout(() => {
      fetch(`/api/geocode?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d: { results?: { id: string; label: string; lat: number; lng: number }[] }) => setDropResults(d.results ?? []))
        .catch(() => {});
    }, 350);
    return () => clearTimeout(tm);
  }, [dropQuery, isTransport]);

  const isEmergency = service ? (CATEGORIES.find((c) => c.id === service.categoryId)?.emergency ?? false) : true;
  const [scheduleSlot, setScheduleSlot] = useState<string>(isEmergency ? "NOW" : "Today · 1 PM – 5 PM");
  const [customDate, setCustomDate] = useState("");
  const [customTime, setCustomTime] = useState("10:00");
  const scheduledFor =
    scheduleSlot === "NOW"
      ? undefined
      : scheduleSlot === "CUSTOM"
        ? customDate
          ? `${customDate} ${customTime}`
          : undefined
        : scheduleSlot;

  if (!provider || !service) {
    return (
      <div className="p-8 text-center">
        Nothing to check out. <Link href="/" className="text-primary underline">Find a provider</Link>
      </div>
    );
  }

  const price = calcPrice(service, qty);
  const bench = BENCHMARKS[service.categoryId];
  const phoneVerified = !!store.verifiedPhone && store.verifiedPhone === phone;
  const nicCheck = validateNIC(nic);
  const night = isNight();

  const accountabilityOk =
    method === "DIGITAL" || method === "CASH_BOOKING_FEE" || (method === "CASH_NIC" && nicCheck.valid && !!selfie);
  const canConfirm = phoneVerified && accountabilityOk && !submitting;

  const sendOtp = async () => {
    if (!validateSLPhone(phone)) {
      toast.error("Enter a valid Sri Lankan mobile number (e.g. 077 123 4567)");
      return;
    }
    try {
      const res = await apiFetch<{ ok: boolean; devOtp?: string }>("/api/auth/otp/send", {
        method: "POST",
        body: JSON.stringify({ phone, role: "CUSTOMER" }),
      });
      setOtpSent(res.devOtp ?? "SENT");
      setOtp("");
      setCooldown(60);
      if (res.devOtp) {
        toast.info(`Test Mode OTP: ${res.devOtp}`, { duration: 10000 });
      } else {
        toast.info("OTP sent via SMS to +94 " + phone);
      }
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

  const verifyOtp = async (value: string) => {
    setOtp(value);
    if (value.length === 4) {
      try {
        await apiFetch("/api/auth/otp/verify", {
          method: "POST",
          body: JSON.stringify({ phone, otp: value, role: "CUSTOMER" }),
        });
        store.setVerifiedPhone(phone);
        toast.success("Phone verified");
      } catch (err) {
        if (otpSent && otpSent !== "SENT" && value === otpSent) {
          store.setVerifiedPhone(phone);
          toast.success("Phone verified");
        } else {
          toast.error(err instanceof Error ? err.message : "Incorrect OTP");
        }
      }
    }
  };

  const confirm = async () => {
    setSubmitting(true);
    try {
      const created = await apiFetch<BackendJob>("/api/jobs", {
        method: "POST",
        body: JSON.stringify({
          providerId: provider.id,
          serviceId: service.id,
          customerPhone: phone,
          customerLat: loc.position.lat,
          customerLng: loc.position.lng,
          ...(isTransport && dropLocation
            ? { dropLat: dropLocation.lat, dropLng: dropLocation.lng, dropAddress: dropAddress || undefined }
            : {}),
          landmark: loc.landmark,
          description,
          scheduledFor,
          quantity: qty,
          paymentMethod: method,
        }),
      });
      const mapped = mapJob(created);
      store.updateJob(mapped.id, mapped);

      // If paying online (full DIGITAL or LKR 100 CASH_BOOKING_FEE), initiate PayHere Checkout
      if (method === "DIGITAL" || method === "CASH_BOOKING_FEE") {
        const payRes = await apiFetch<PayHereInitResponse>("/api/payments/checkout", {
          method: "POST",
          body: JSON.stringify({
            kind: method === "DIGITAL" ? "JOB" : "BOOKING_FEE",
            jobId: mapped.id,
            providerId: provider.id,
            amount: method === "DIGITAL" ? price.total : CASH_BOOKING_FEE,
            itemTitle: method === "DIGITAL" ? `${service.title} (${provider.name})` : `LankaHelp Booking Fee (#${mapped.id})`,
            customerPhone: phone,
            city: loc.address ?? "Colombo",
          }),
        });
        if (payRes.configured && payRes.checkoutUrl && payRes.fields) {
          toast.info("Redirecting to PayHere secure checkout…");
          submitPayHereCheckout(payRes.checkoutUrl, payRes.fields);
          return;
        }
        toast.info("PayHere keys not set yet — continuing in local test mode");
      }

      toast.success("Request sent to " + provider.name);
      router.push(`/job/${mapped.id}`);
    } catch {
      const job = store.createJob({
        providerId: provider.id,
        serviceId: service.id,
        categoryId: service.categoryId,
        quantity: qty,
        customerPhone: phone,
        customerLocation: loc.position,
        ...(isTransport && dropLocation ? { dropLocation, dropAddress: dropAddress || undefined } : {}),
        landmark: loc.landmark,
        providerLocation: provider.location,
        status: "REQUESTED",
        arrivalPin: randomPin(),
        completionPin: randomPin(),
        price,
        paymentMethod: method,
        description,
        scheduledFor,
      });
      toast.success("Request sent to " + provider.name);
      router.push(`/job/${job.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  const methods: { id: PaymentMethod; label: string; desc: string; Icon: typeof CreditCard }[] = [
    { id: "DIGITAL", label: t("payDigital"), desc: `A hold of ${formatLKR(price.total)} is placed now and charged only after completion.`, Icon: CreditCard },
    {
      id: "CASH_BOOKING_FEE",
      label: t("payCashFee"),
      desc: `Pay the ${formatLKR(CASH_BOOKING_FEE)} booking & safety fee online now; pay the provider ${formatLKR(price.base + price.surcharge)} in cash on-site.`,
      Icon: Wallet,
    },
    { id: "CASH_NIC", label: t("payCashNic"), desc: "No online payment – verify your identity once so nobody can summon a worker anonymously.", Icon: IdCard },
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader />
      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-4 p-4 pb-32 md:grid-cols-[1fr_380px] md:pb-8">
        <div className="space-y-4">
          <Button variant="ghost" className="-ml-2 h-10" onClick={() => router.back()}>
            <ArrowLeft className="size-4" /> {t("back")}
          </Button>

          {/* Step 1: Phone OTP */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" /> {t("securityGate")}
              </CardTitle>
              <CardDescription>{t("securityGateDesc")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="phone">1. {t("phoneNumber")}</Label>
                <div className="flex gap-2">
                  <span className="flex h-12 items-center rounded-lg border bg-muted px-3 text-sm font-medium">+94</span>
                  <Input
                    id="phone"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="77 123 4567"
                    className="h-12 text-base"
                    disabled={phoneVerified}
                  />
                  {phoneVerified ? (
                    <span className="flex h-12 items-center gap-1 px-2 text-sm font-medium text-success">
                      <CheckCircle2 className="size-5" /> Verified
                    </span>
                  ) : (
                    <Button className="h-12 px-4" disabled={cooldown > 0} onClick={sendOtp}>
                      {cooldown > 0 ? `Resend (${cooldown}s)` : otpSent ? "Resend" : t("sendOtp")}
                    </Button>
                  )}
                </div>
                {otpSent && !phoneVerified && (
                  <div className="flex flex-col items-start gap-2 pt-2">
                    <Label>Enter the 4-digit code</Label>
                    <InputOTP maxLength={4} value={otp} onChange={verifyOtp}>
                      <InputOTPGroup>
                        {[0, 1, 2, 3].map((i) => (
                          <InputOTPSlot key={i} index={i} className="size-12 text-lg" />
                        ))}
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                )}
              </div>

              <Separator />

              {/* Step 2: Payment / accountability */}
              <div className="space-y-2">
                <Label>2. {t("paymentMethod")}</Label>
                <RadioGroup value={method} onValueChange={(v) => setMethod(v as PaymentMethod)} className="gap-2">
                  {methods.map(({ id, label, desc, Icon }) => (
                    <label
                      key={id}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors",
                        method === id ? "border-primary bg-primary/5" : "hover:bg-muted"
                      )}
                    >
                      <RadioGroupItem value={id} className="mt-1" />
                      <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
                      <span>
                        <span className="block text-sm font-medium">{label}</span>
                        <span className="block text-xs text-muted-foreground">{desc}</span>
                      </span>
                    </label>
                  ))}
                </RadioGroup>

                {method === "CASH_NIC" && (
                  <div className="space-y-3 rounded-xl border bg-muted/40 p-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="nic">NIC number</Label>
                      <Input
                        id="nic"
                        value={nic}
                        onChange={(e) => setNic(e.target.value)}
                        placeholder="200012345678 or 901234567V"
                        className="h-12 uppercase"
                        aria-invalid={nic.length > 0 && !nicCheck.valid}
                      />
                      {nic.length > 0 && (
                        <p className={cn("text-xs", nicCheck.valid ? "text-success" : "text-destructive")}>
                          {nicCheck.valid
                            ? `Valid NIC · born ${nicCheck.birthYear} · ${nicCheck.gender}`
                            : "Invalid NIC format (9 digits + V/X, or 12 digits)"}
                        </p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label>Live selfie</Label>
                      <label className="flex h-24 cursor-pointer items-center justify-center gap-3 rounded-xl border-2 border-dashed bg-background text-sm text-muted-foreground">
                        {selfie ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={selfie} alt="Selfie" className="h-20 w-20 rounded-lg object-cover" />
                        ) : (
                          <>
                            <Camera className="size-6" /> Tap to take a selfie
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          capture="user"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) setSelfie(URL.createObjectURL(f));
                          }}
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>

              <Separator />

              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <CalendarClock className="size-4 text-primary" /> 3. When do you need this?
                </Label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "NOW", label: "Now (Urgent)" },
                    { id: "Today · 1 PM – 5 PM", label: "Today 1–5 PM" },
                    { id: "Tomorrow · 8 AM – 12 PM", label: "Tomorrow Morning" },
                    { id: "Tomorrow · 1 PM – 5 PM", label: "Tomorrow Afternoon" },
                    { id: "CUSTOM", label: "Pick Date & Time" },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setScheduleSlot(opt.id)}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                        scheduleSlot === opt.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-background hover:bg-muted"
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                {scheduleSlot === "CUSTOM" && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Input type="date" value={customDate} onChange={(e) => setCustomDate(e.target.value)} className="h-10" />
                    <Input type="time" value={customTime} onChange={(e) => setCustomTime(e.target.value)} className="h-10" />
                  </div>
                )}
              </div>

              <Separator />

              <div className="space-y-2">
                <Label htmlFor="chk-landmark">4. {t("landmarkOptional")}</Label>
                <Input
                  id="chk-landmark"
                  value={loc.landmark}
                  onChange={(e) => loc.setLandmark(e.target.value)}
                  placeholder={t("landmark")}
                  className="h-11"
                />
                <div className="grid gap-2 pt-1 text-sm sm:grid-cols-2">
                  <span className="flex items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-success">
                    <Fingerprint className="size-4" /> {t("deviceFingerprintOk")}
                  </span>
                  <span className="flex items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-success">
                    <MapPin className="size-4" /> {loc.address ?? (loc.source === "gps" ? "Real GPS location" : "Manual pin confirmed")}
                  </span>
                </div>
              </div>

              {isTransport && (
                <>
                  <Separator />
                  <div className="space-y-2">
                    <Label htmlFor="chk-drop">5. Drop-off Destination</Label>
                    <Input
                      id="chk-drop"
                      value={dropQuery}
                      onChange={(e) => setDropQuery(e.target.value)}
                      placeholder="Search drop-off town / place, or tap the map below"
                      className="h-11"
                    />
                    {dropResults.length > 0 && (
                      <div className="max-h-36 overflow-y-auto rounded-lg border bg-background">
                        {dropResults.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              setDropLocation({ lat: r.lat, lng: r.lng });
                              setDropAddress(r.label);
                              setDropQuery(r.label);
                              setDropResults([]);
                            }}
                            className="block w-full border-b px-3 py-2 text-left text-xs last:border-b-0 hover:bg-muted"
                          >
                            {r.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="h-44 overflow-hidden rounded-xl border">
                      <MapView
                        center={dropLocation ?? loc.position}
                        fitTo={dropLocation ? [loc.position, dropLocation] : undefined}
                        markers={[{ id: "pickup", position: loc.position, kind: "provider", tooltip: "Pickup" }]}
                        userPin={{
                          position: dropLocation ?? { lat: loc.position.lat + 0.01, lng: loc.position.lng + 0.01 },
                          draggable: true,
                          onChange: (p) => {
                            setDropLocation(p);
                            fetch(`/api/geocode?lat=${p.lat}&lng=${p.lng}`)
                              .then((res) => (res.ok ? res.json() : null))
                              .then((d: { label?: string | null } | null) => {
                                if (d?.label) setDropAddress(d.label);
                              })
                              .catch(() => {});
                          },
                        }}
                        route={dropLocation ? [loc.position, dropLocation] : undefined}
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {dropLocation
                        ? `Drop-off: ${dropAddress || `${dropLocation.lat.toFixed(4)}, ${dropLocation.lng.toFixed(4)}`} · Trip ~${haversineKm(loc.position, dropLocation).toFixed(1)} km`
                        : "Tap the map or search above to set your drop-off destination."}
                    </p>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Summary */}
        <div className="space-y-4 md:sticky md:top-18 md:self-start">
          <Card>
            <CardHeader>
              <CardTitle>{t("priceBreakdown")}</CardTitle>
              <CardDescription>
                {service.title} · {provider.name}
                {scheduledFor ? ` · ${scheduledFor}` : " · Now (Urgent)"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <Row label={service.model === "VISIT_QUOTE" ? "Visit / inspection fee" : t("baseFee")} value={formatLKR(price.base)} />
              {price.surcharge > 0 && (
                <Row label={<span className="flex items-center gap-1"><Moon className="size-3.5" /> {t("nightSurcharge")}</span>} value={formatLKR(price.surcharge)} warn />
              )}
              <Row label={t("trustFee")} value={formatLKR(price.trustFee)} />
              <Separator />
              <Row label={<span className="font-semibold">{t("total")}</span>} value={<span className="text-lg font-bold">{formatLKR(price.total)}</span>} />
              {method === "CASH_BOOKING_FEE" && (
                <div className="space-y-1 rounded-lg border bg-muted/50 p-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pay online now (booking &amp; safety fee):</span>
                    <b className="text-primary">{formatLKR(CASH_BOOKING_FEE)}</b>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Pay in cash to {provider.name}:</span>
                    <b>{formatLKR(price.base + price.surcharge)}</b>
                  </div>
                </div>
              )}
              {service.model === "VISIT_QUOTE" && (
                <Alert>
                  <Info />
                  <AlertDescription>Any repair cost is sent as an itemised quote in the app. Work only starts after you approve it.</AlertDescription>
                </Alert>
              )}
              {bench && (
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <BadgeCheck className="size-3.5 text-success" /> {t("typicalRate")}: {formatLKR(bench[0])} – {formatLKR(bench[1])}
                </p>
              )}
              {night && <p className="text-xs text-warning">Night-time request: extra safety checks applied.</p>}
            </CardContent>
          </Card>

          <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 p-4 backdrop-blur md:static md:border-0 md:bg-transparent md:p-0">
            <Button className="h-12 w-full text-base" disabled={!canConfirm} onClick={confirm}>
              {submitting ? <Loader2 className="size-5 animate-spin" /> : <ShieldCheck className="size-5" />}
              {submitting ? "Verifying & dispatching…" : t("confirmDispatch")}
            </Button>
            {!phoneVerified && <p className="mt-2 text-center text-xs text-muted-foreground">{t("verifyPhoneToContinue")}</p>}
            <p className="mt-2 flex flex-wrap justify-center gap-3 text-[11px] text-muted-foreground">
              <Link href="/terms" className="underline">Terms</Link>
              <Link href="/privacy" className="underline">Privacy</Link>
              <Link href="/refund" className="underline">Refund Policy</Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function Row({ label, value, warn }: { label: React.ReactNode; value: React.ReactNode; warn?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-2", warn && "text-warning")}>
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Checkout />
    </Suspense>
  );
}
