"use client";

import { useEffect, useState } from "react";
import { apiFetch, mapProvider, type BackendProvider } from "./api";
import { IS_DEMO } from "./config";
import { PROVIDERS } from "./mock-data";
import type { Provider } from "./types";

/** Fetches live providers from the SQL backend. Falls back to mock data only when IS_DEMO is enabled. */
export function useProviders() {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromApi, setFromApi] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch<{ providers: BackendProvider[] }>("/api/providers")
      .then((res) => {
        if (!active) return;
        setProviders((res.providers ?? []).map(mapProvider));
        setFromApi(true);
      })
      .catch(() => {
        if (active && IS_DEMO) setProviders(PROVIDERS);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return { providers, loading, fromApi };
}

export function useProviderById(id: string) {
  const [provider, setProvider] = useState<Provider | undefined>(() =>
    IS_DEMO ? PROVIDERS.find((p) => p.id === id) : undefined
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<BackendProvider>(`/api/providers/${encodeURIComponent(id)}`)
      .then((res) => {
        if (active) setProvider(mapProvider(res));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  return { provider, loading };
}
