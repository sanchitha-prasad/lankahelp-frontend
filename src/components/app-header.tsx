"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { Check, Languages, LogOut, Monitor, Moon, ShieldCheck, Sun, UserCog } from "lucide-react";
import { PwaInstallButton } from "@/components/pwa-install";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT, type Lang } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "si", label: "සිංහල" },
  { id: "ta", label: "தமிழ்" },
];

export function AppHeader({ mode = "customer" }: { mode?: "customer" | "provider" }) {
  const { t, lang, setLang } = useT();
  const { theme, setTheme } = useTheme();
  const { provider, updateProvider } = useStore();
  const router = useRouter();

  return (
    <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur md:px-5">
      <Link href={mode === "provider" ? "/provider/dashboard" : "/"} className="flex items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <ShieldCheck className="size-5" />
        </span>
        <span className="leading-tight">
          <span className="block text-sm font-bold">{t("appName")}</span>
          <span className="hidden text-[11px] text-muted-foreground sm:block">
            {mode === "provider" ? t("providerMode") : t("tagline")}
          </span>
        </span>
      </Link>

      <div className="ml-auto flex items-center gap-1">
        <PwaInstallButton />
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }))}
            aria-label="Language"
          >
            <Languages className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Language</DropdownMenuLabel>
              {LANGS.map((l) => (
                <DropdownMenuItem key={l.id} onClick={() => setLang(l.id)}>
                  {l.label}
                  {lang === l.id && <Check className="ml-auto size-4" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }))} aria-label="Theme">
            <Sun className="size-5 dark:hidden" />
            <Moon className="hidden size-5 dark:block" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Theme</DropdownMenuLabel>
              {[
                { id: "light", label: "Light", Icon: Sun },
                { id: "dark", label: "Dark", Icon: Moon },
                { id: "system", label: "System", Icon: Monitor },
              ].map(({ id, label, Icon }) => (
                <DropdownMenuItem key={id} onClick={() => setTheme(id)}>
                  <Icon className="size-4" /> {label}
                  {theme === id && <Check className="ml-auto size-4" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {mode === "customer" ? (
          <Link
            href={provider.loggedIn ? "/provider/dashboard" : "/provider/login"}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 rounded-full px-3")}
          >
            <UserCog className="size-4" />
            <span className="hidden sm:inline">{provider.loggedIn ? t("providerMode") : t("providerLogin")}</span>
            <span className="sm:hidden">Provider</span>
          </Link>
        ) : (
          <>
            <Link href="/" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "h-10 rounded-full px-3")}>
              <span className="hidden sm:inline">{t("customerMode")}</span>
              <span className="sm:hidden">Customer</span>
            </Link>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label={t("logout")}
              onClick={() => {
                updateProvider({ loggedIn: false, online: false });
                router.push("/");
              }}
            >
              <LogOut className="size-5" />
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
