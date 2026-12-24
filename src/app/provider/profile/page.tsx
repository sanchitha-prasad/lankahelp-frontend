"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BadgeCheck, Camera, Car, Landmark, Phone, Save, ShieldCheck, Siren, User } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { ProviderNav } from "@/components/provider-nav";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, type BackendProvider } from "@/lib/api";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export default function ProviderProfilePage() {
  const { provider, updateProvider } = useStore();

  const [name, setName] = useState(provider.name || "");
  const [phone, setPhone] = useState(provider.phone || "77 234 5678");
  const [bio, setBio] = useState(provider.bio || "");
  const [vehiclePlate, setVehiclePlate] = useState(provider.vehiclePlate || "");
  const [emergencyContact, setEmergencyContact] = useState(provider.emergencyContact || "");
  const [bank, setBank] = useState(provider.bankAccount?.bank || "Bank of Ceylon (BOC)");
  const [accountNo, setAccountNo] = useState(provider.bankAccount?.accountNo || "");
  const [holder, setHolder] = useState(provider.bankAccount?.holder || provider.name || "");
  const [avatarUrl, setAvatarUrl] = useState(provider.avatarUrl || "");

  // Populate fields from SQL after refresh / hydration
  useEffect(() => {
    if (!provider.id) return;
    apiFetch<BackendProvider>(`/api/providers/${encodeURIComponent(provider.id)}`)
      .then((p) => {
        if (p.name) setName(p.name);
        if (p.bio) setBio(p.bio);
        if (p.vehiclePlate) setVehiclePlate(p.vehiclePlate);
        if (p.emergencyContact) setEmergencyContact(p.emergencyContact);
        if (p.bankName) setBank(p.bankName);
        if (p.bankAccountNo) setAccountNo(p.bankAccountNo);
        if (p.bankHolder) setHolder(p.bankHolder);
      })
      .catch(() => {});
  }, [provider.id]);

  useEffect(() => {
    if (provider.phone && !phone) setPhone(provider.phone);
  }, [provider.phone, phone]);

  const initials = name
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const saveProfile = async () => {
    if (name.trim().length < 2) return toast.error("Enter your full name");
    if (provider.id) {
      await apiFetch("/api/providers/me", {
        method: "PUT",
        body: JSON.stringify({
          providerId: provider.id,
          name: name.trim(),
          bio: bio.trim(),
          vehiclePlate: vehiclePlate.trim().toUpperCase(),
          emergencyContact: emergencyContact.trim(),
          bankName: bank.trim(),
          bankAccountNo: accountNo.trim(),
          bankHolder: holder.trim(),
        }),
      }).catch(() => {});
    }
    updateProvider({
      name: name.trim(),
      phone: phone.trim(),
      bio: bio.trim(),
      vehiclePlate: vehiclePlate.trim().toUpperCase(),
      emergencyContact: emergencyContact.trim(),
      avatarUrl: avatarUrl || undefined,
      bankAccount: { bank: bank.trim(), accountNo: accountNo.trim(), holder: holder.trim() },
    });
    toast.success("Profile information saved");
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <AppHeader mode="provider" />
      <div className="flex flex-1">
        <ProviderNav />
        <main className="mx-auto w-full max-w-4xl flex-1 space-y-5 p-4 pb-24 md:pb-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold">Profile Information</h1>
              <p className="text-sm text-muted-foreground">Manage your public profile, CEFT bank details, and safety contact.</p>
            </div>
            <Badge
              variant="outline"
              className={cn(
                "px-3 py-1",
                provider.kycStatus === "VERIFIED_PRO"
                  ? "border-success/40 bg-success/10 text-success"
                  : "border-warning/40 bg-warning/10 text-warning"
              )}
            >
              {provider.kycStatus === "VERIFIED_PRO" ? (
                <>
                  <BadgeCheck className="mr-1 size-3.5" /> Verified Pro
                </>
              ) : (
                "Verification: " + provider.kycStatus.replace("_", " ")
              )}
            </Badge>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Public Profile */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <User className="size-4 text-primary" /> Public Details
                </CardTitle>
                <CardDescription>Shown to customers before they book you.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-4">
                  <Avatar className="size-16 border">
                    {avatarUrl && <AvatarImage src={avatarUrl} alt={name} />}
                    <AvatarFallback className="bg-primary/10 text-lg font-bold text-primary">{initials || "PR"}</AvatarFallback>
                  </Avatar>
                  <label className={cn(buttonVariants({ variant: "outline", size: "sm" }), "cursor-pointer")}>
                    <Camera className="size-4" /> Change Photo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) setAvatarUrl(URL.createObjectURL(f));
                      }}
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pr-name">Display Name</Label>
                  <Input id="pr-name" value={name} onChange={(e) => setName(e.target.value)} className="h-11" />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-phone">Mobile (+94)</Label>
                    <div className="relative">
                      <Phone className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input id="pr-phone" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-11 pl-9" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-plate">Vehicle Plate</Label>
                    <div className="relative">
                      <Car className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        id="pr-plate"
                        value={vehiclePlate}
                        onChange={(e) => setVehiclePlate(e.target.value)}
                        placeholder="WP CAB-4521"
                        className="h-11 pl-9 uppercase"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pr-bio">Bio & Experience</Label>
                  <Textarea
                    id="pr-bio"
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Years of experience, tools you carry, areas you cover…"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Bank & Safety */}
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Landmark className="size-4 text-primary" /> CEFT Bank Payout Account
                  </CardTitle>
                  <CardDescription>Where your digital job earnings are settled.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-bank">Bank Name</Label>
                    <Input id="pr-bank" value={bank} onChange={(e) => setBank(e.target.value)} className="h-11" />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="pr-acc">Account Number</Label>
                      <Input id="pr-acc" value={accountNo} onChange={(e) => setAccountNo(e.target.value)} placeholder="1000 1234 4412" className="h-11" />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pr-holder">Account Holder</Label>
                      <Input id="pr-holder" value={holder} onChange={(e) => setHolder(e.target.value)} className="h-11" />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Siren className="size-4 text-sos" /> Safety & Verification
                  </CardTitle>
                  <CardDescription>Emergency contact notified if you trigger SOS on a job.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="pr-sos">Emergency Contact Number</Label>
                    <Input
                      id="pr-sos"
                      value={emergencyContact}
                      onChange={(e) => setEmergencyContact(e.target.value)}
                      placeholder="077 999 8888"
                      className="h-11"
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border bg-muted/40 p-3 text-xs">
                    <div>
                      <p className="font-semibold">NIC: {provider.nic || "Not submitted"}</p>
                      <p className="text-muted-foreground">Base: {provider.baseTown} ({provider.radiusKm} km radius)</p>
                    </div>
                    <Link href="/provider/onboarding" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                      <ShieldCheck className="size-3.5" /> KYC
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>

          <Button className="h-12 w-full text-base sm:w-auto sm:px-8" onClick={saveProfile}>
            <Save className="size-4" /> Save Profile Information
          </Button>
        </main>
      </div>
    </div>
  );
}
