"use client";

import { ThemeProvider } from "next-themes";
import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { PwaServiceWorker } from "@/components/pwa-install";
import { LanguageProvider } from "@/lib/i18n";
import { StoreProvider } from "@/lib/store";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <LanguageProvider>
        <StoreProvider>
          <PwaServiceWorker />
          {children}
          <Toaster position="top-center" richColors />
        </StoreProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
