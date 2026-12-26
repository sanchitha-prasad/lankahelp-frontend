import { io, type Socket } from "socket.io-client";
import type {
  CategoryId,
  Job,
  JobStatus,
  KycStatus,
  PaymentMethod,
  PricingModel,
  Provider,
  QuoteItem,
  Service,
  TrustBadge,
  WalletTxn,
} from "./types";

export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

let socket: Socket | null = null;
export function getSocket(): Socket {
  if (!socket) {
    socket = io(API_URL, { autoConnect: true, transports: ["websocket", "polling"] });
  }
  return socket;
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export type BackendService = {
  id: string;
  categoryId: string;
  title: string;
  model: string;
  price: number;
  baseFee: number | null;
  unitLabel: string | null;
  minHours: number | null;
  nightSurchargePct: number | null;
};

export type BackendProvider = {
  id: string;
  name: string;
  initials: string;
  bio: string;
  nic?: string | null;
  nicFrontUrl?: string | null;
  nicBackUrl?: string | null;
  selfieUrl?: string | null;
  policeDocUrl?: string | null;
  kycNotes?: string | null;
  kycStatus: string;
  badges: string | string[];
  vehiclePlate?: string | null;
  emergencyContact?: string | null;
  bankName?: string | null;
  bankAccountNo?: string | null;
  bankHolder?: string | null;
  online: boolean;
  baseTown: string;
  baseLat: number;
  baseLng: number;
  radiusKm: number;
  rating: number;
  jobsDone: number;
  walletAvailable?: number;
  walletPending?: number;
  walletCredit?: number;
  services?: BackendService[];
};

export type BackendJob = {
  id: string;
  trackToken: string;
  customerPhone: string;
  providerId: string;
  serviceId: string;
  categoryId: string;
  quantity: number;
  description?: string | null;
  landmark?: string | null;
  scheduledFor?: string | null;
  customerLat: number;
  customerLng: number;
  dropLat?: number | null;
  dropLng?: number | null;
  dropAddress?: string | null;
  providerLat: number;
  providerLng: number;
  status: string;
  arrivalPin?: string;
  completionPin?: string;
  basePrice: number;
  surcharge: number;
  trustFee: number;
  totalPrice: number;
  paymentMethod: string;
  quoteStatus?: string | null;
  beforePhotoUrl?: string | null;
  afterPhotoUrl?: string | null;
  rating?: number | null;
  createdAt: string;
  provider?: BackendProvider;
  service?: BackendService;
  quoteItems?: QuoteItem[];
};

export function mapService(s: BackendService): Service {
  return {
    id: s.id,
    categoryId: s.categoryId as CategoryId,
    title: s.title,
    model: s.model as PricingModel,
    price: s.price,
    baseFee: s.baseFee ?? undefined,
    unitLabel: s.unitLabel ?? undefined,
    minHours: s.minHours ?? undefined,
    nightSurchargePct: s.nightSurchargePct ?? undefined,
  };
}

export function mapProvider(p: BackendProvider): Provider {
  const badges = (typeof p.badges === "string" ? JSON.parse(p.badges) : p.badges) as TrustBadge[];
  return {
    id: p.id,
    name: p.name || "Provider",
    photo: p.initials || "PR",
    town: p.baseTown,
    location: { lat: p.baseLat, lng: p.baseLng },
    rating: p.rating,
    jobsDone: p.jobsDone,
    badges: badges ?? [],
    vehiclePlate: p.vehiclePlate ?? undefined,
    online: p.online,
    bio: p.bio,
    services: (p.services ?? []).map(mapService),
  };
}

export function mapJob(j: BackendJob): Job {
  return {
    id: j.id,
    trackToken: j.trackToken,
    providerId: j.providerId,
    serviceId: j.serviceId,
    categoryId: j.categoryId as CategoryId,
    quantity: j.quantity,
    customerPhone: j.customerPhone,
    customerLocation: { lat: j.customerLat, lng: j.customerLng },
    dropLocation:
      typeof j.dropLat === "number" && typeof j.dropLng === "number" ? { lat: j.dropLat, lng: j.dropLng } : undefined,
    dropAddress: j.dropAddress ?? undefined,
    landmark: j.landmark ?? "",
    providerLocation: { lat: j.providerLat, lng: j.providerLng },
    status: j.status as JobStatus,
    arrivalPin: j.arrivalPin ?? "",
    completionPin: j.completionPin ?? "",
    price: {
      base: j.basePrice,
      surcharge: j.surcharge,
      trustFee: j.trustFee,
      total: j.totalPrice,
    },
    paymentMethod: j.paymentMethod as PaymentMethod,
    quote:
      j.quoteStatus && j.quoteItems
        ? { items: j.quoteItems, status: j.quoteStatus as "PENDING" | "APPROVED" | "DECLINED" }
        : undefined,
    beforePhoto: j.beforePhotoUrl ?? undefined,
    afterPhoto: j.afterPhotoUrl ?? undefined,
    rating: j.rating ?? undefined,
    description: j.description ?? undefined,
    scheduledFor: j.scheduledFor ?? undefined,
    createdAt: new Date(j.createdAt).getTime(),
  };
}

export function mapWalletTxn(t: { id: string; label: string; amount: number; kind: string; createdAt: string }): WalletTxn {
  return {
    id: t.id,
    label: t.label,
    amount: t.amount,
    kind: t.kind as WalletTxn["kind"],
    at: new Date(t.createdAt).getTime(),
  };
}

export function mapKycStatus(s: string): KycStatus {
  return s as KycStatus;
}

export type PayHereInitResponse = {
  configured: boolean;
  orderId: string;
  checkoutUrl?: string;
  fields?: Record<string, string>;
  message?: string;
};

/** Creates and auto-submits a hidden HTML form to redirect to PayHere's hosted checkout page. */
export function submitPayHereCheckout(checkoutUrl: string, fields: Record<string, string>) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = checkoutUrl;
  for (const [k, v] of Object.entries(fields)) {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = k;
    input.value = v;
    form.appendChild(input);
  }
  document.body.appendChild(form);
  form.submit();
}
