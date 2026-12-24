"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DEFAULT_CENTER, getProvider } from "./mock-data";
import { COMMISSION_RATE, randomId } from "./pricing";
import type { Job, ProviderAccount, Service, WalletTxn } from "./types";

/**
 * Mock client-side store (localStorage-backed, synced across tabs).
 * Replace with real API calls when the backend is ready.
 */

type State = {
  verifiedPhone: string | null;
  jobs: Record<string, Job>;
  provider: ProviderAccount;
};

const DEFAULT_PROVIDER: ProviderAccount = {
  loggedIn: false,
  phone: "",
  name: "",
  bio: "",
  nic: "",
  vehiclePlate: "",
  emergencyContact: "",
  bankAccount: { bank: "", accountNo: "", holder: "" },
  kycStatus: "NOT_STARTED",
  online: false,
  baseTown: "Colombo",
  baseLocation: { lat: 6.9271, lng: 79.8612 },
  radiusKm: 10,
  services: [],
  wallet: {
    available: 0,
    pending: 0,
    credit: 1000,
    txns: [],
  },
};

const INITIAL: State = { verifiedPhone: null, jobs: {}, provider: DEFAULT_PROVIDER };
const KEY = "lankahelp-state-v2";

type Ctx = State & {
  hydrated: boolean;
  setVerifiedPhone: (p: string) => void;
  createJob: (j: Omit<Job, "id" | "trackToken" | "createdAt">) => Job;
  updateJob: (id: string, patch: Partial<Job>) => void;
  updateProvider: (patch: Partial<ProviderAccount>) => void;
  upsertService: (s: Service) => void;
  removeService: (id: string) => void;
  addTxns: (t: Omit<WalletTxn, "id" | "at">[]) => void;
  completeJobPayout: (job: Job) => void;
  resetDemo: () => void;
};

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(INITIAL);
  const [hydrated, setHydrated] = useState(false);
  const skipWrite = useRef(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setState({ ...INITIAL, ...JSON.parse(raw) });
    } catch {}
    setHydrated(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) {
        skipWrite.current = true;
        setState(JSON.parse(e.newValue));
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (skipWrite.current) {
      skipWrite.current = false;
      return;
    }
    localStorage.setItem(KEY, JSON.stringify(state));
  }, [state, hydrated]);

  const setVerifiedPhone = useCallback((p: string) => setState((s) => ({ ...s, verifiedPhone: p })), []);

  const createJob: Ctx["createJob"] = useCallback((j) => {
    const job: Job = { ...j, id: randomId(), trackToken: randomId("T") + randomId(), createdAt: Date.now() };
    setState((s) => ({ ...s, jobs: { ...s.jobs, [job.id]: job } }));
    return job;
  }, []);

  const updateJob = useCallback(
    (id: string, patch: Partial<Job>) =>
      setState((s) => ({
        ...s,
        jobs: {
          ...s.jobs,
          [id]: s.jobs[id] ? { ...s.jobs[id], ...patch } : (patch as Job),
        },
      })),
    []
  );

  const updateProvider = useCallback(
    (patch: Partial<ProviderAccount>) => setState((s) => ({ ...s, provider: { ...s.provider, ...patch } })),
    []
  );

  const upsertService = useCallback(
    (svc: Service) =>
      setState((s) => {
        const exists = s.provider.services.some((x) => x.id === svc.id);
        const services = exists ? s.provider.services.map((x) => (x.id === svc.id ? svc : x)) : [...s.provider.services, svc];
        return { ...s, provider: { ...s.provider, services } };
      }),
    []
  );

  const removeService = useCallback(
    (id: string) =>
      setState((s) => ({ ...s, provider: { ...s.provider, services: s.provider.services.filter((x) => x.id !== id) } })),
    []
  );

  const addTxns = useCallback(
    (txns: Omit<WalletTxn, "id" | "at">[]) =>
      setState((s) => {
        const full = txns.map((t) => ({ ...t, id: randomId(), at: Date.now() }));
        const isCredit = (k: WalletTxn["kind"]) => k === "TOPUP" || k === "FEE";
        const availDelta = full
          .filter((t) => !isCredit(t.kind) && t.kind !== "CASH_EARNING")
          .reduce((a, t) => a + t.amount, 0);
        const creditDelta = full.filter((t) => isCredit(t.kind)).reduce((a, t) => a + t.amount, 0);
        const cashDelta = full.filter((t) => t.kind === "CASH_EARNING").reduce((a, t) => a + t.amount, 0);
        return {
          ...s,
          provider: {
            ...s.provider,
            wallet: {
              ...s.provider.wallet,
              available: s.provider.wallet.available + availDelta,
              credit: s.provider.wallet.credit + creditDelta,
              cashCollected: (s.provider.wallet.cashCollected ?? 0) + cashDelta,
              txns: [...full, ...s.provider.wallet.txns],
            },
          },
        };
      }),
    []
  );

  const completeJobPayout = useCallback(
    (job: Job) => {
      const quoteTotal = job.quote?.status === "APPROVED" ? job.quote.items.reduce((a, i) => a + i.amount, 0) : 0;
      const earning = job.price.base + job.price.surcharge + quoteTotal;
      const commission = Math.round(earning * COMMISSION_RATE);
      const svc = getProvider(job.providerId)?.services.find((s) => s.id === job.serviceId);
      if (job.paymentMethod === "DIGITAL") {
        addTxns([
          { label: `Job #${job.id} – ${svc?.title ?? "Service"}`, amount: earning, kind: "EARNING" },
          { label: `Platform commission (${COMMISSION_RATE * 100}%)`, amount: -commission, kind: "COMMISSION" },
        ]);
      } else {
        const extraTrust = job.paymentMethod === "CASH_NIC" ? job.price.trustFee : 0;
        addTxns([
          { label: `Cash collected – Job #${job.id} (${svc?.title ?? "Service"})`, amount: earning + extraTrust, kind: "CASH_EARNING" },
          { label: `Cash job #${job.id} – platform fee (12%)`, amount: -commission, kind: "FEE" },
          ...(extraTrust > 0 ? [{ label: `Cash job #${job.id} – trust & safety fee`, amount: -extraTrust, kind: "FEE" as const }] : []),
        ]);
      }
    },
    [addTxns]
  );

  const resetDemo = useCallback(() => setState(INITIAL), []);

  return (
    <StoreContext.Provider
      value={{
        ...state,
        hydrated,
        setVerifiedPhone,
        createJob,
        updateJob,
        updateProvider,
        upsertService,
        removeService,
        addTxns,
        completeJobPayout,
        resetDemo,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside StoreProvider");
  return ctx;
}

export { DEFAULT_CENTER };
