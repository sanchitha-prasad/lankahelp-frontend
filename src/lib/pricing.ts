import type { LatLng, PriceBreakdown, Service } from "./types";

/** Customer Trust & Safety Fee. Set to 0 for launch promo. */
export const TRUST_FEE = 100;
/** Online booking fee for cash jobs — matches TRUST_FEE so cash-on-site equals the exact service fee. */
export const CASH_BOOKING_FEE = TRUST_FEE;
/** Platform commission taken from provider earnings. */
export const COMMISSION_RATE = 0.12;

export function formatLKR(n: number) {
  return `LKR ${Math.round(n).toLocaleString("en-LK")}`;
}

export function isNight(date = new Date()) {
  const h = date.getHours();
  return h >= 21 || h < 6;
}

export function calcPrice(service: Service, quantity = 1, date = new Date()): PriceBreakdown {
  let base = 0;
  switch (service.model) {
    case "FIXED":
      base = service.price;
      break;
    case "PER_UNIT":
      base = (service.baseFee ?? 0) + service.price * Math.max(1, quantity);
      break;
    case "HOURLY":
      base = service.price * Math.max(quantity, service.minHours ?? 1);
      break;
    case "VISIT_QUOTE":
      base = service.price;
      break;
  }
  const surcharge = isNight(date) && service.nightSurchargePct ? Math.round((base * service.nightSurchargePct) / 100) : 0;
  return { base, surcharge, trustFee: TRUST_FEE, total: base + surcharge + TRUST_FEE };
}

/** Short human label, e.g. "LKR 500 / tree" */
export function pricingLabel(s: Service) {
  switch (s.model) {
    case "FIXED":
      return formatLKR(s.price);
    case "PER_UNIT":
      return `${s.baseFee ? formatLKR(s.baseFee) + " + " : ""}${formatLKR(s.price)} / ${s.unitLabel ?? "unit"}`;
    case "HOURLY":
      return `${formatLKR(s.price)} / hr${s.minHours ? ` (min ${s.minHours}h)` : ""}`;
    case "VISIT_QUOTE":
      return `Visit ${formatLKR(s.price)} + quote`;
  }
}

export function haversineKm(a: LatLng, b: LatLng) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

/** Rough urban ETA at ~25 km/h, minimum 3 minutes */
export function etaMinutes(km: number) {
  return Math.max(3, Math.round((km / 25) * 60));
}

/** Validates old (9 digits + V/X) and new (12 digits) Sri Lankan NIC formats incl. day-of-year check. */
export function validateNIC(raw: string): { valid: boolean; birthYear?: number; gender?: "Male" | "Female" } {
  const nic = raw.trim().toUpperCase();
  let year: number;
  let days: number;
  if (/^\d{9}[VX]$/.test(nic)) {
    year = 1900 + parseInt(nic.slice(0, 2), 10);
    days = parseInt(nic.slice(2, 5), 10);
  } else if (/^\d{12}$/.test(nic)) {
    year = parseInt(nic.slice(0, 4), 10);
    days = parseInt(nic.slice(4, 7), 10);
  } else {
    return { valid: false };
  }
  const female = days > 500;
  const d = female ? days - 500 : days;
  if (d < 1 || d > 366 || year < 1900 || year > new Date().getFullYear() - 16) return { valid: false };
  return { valid: true, birthYear: year, gender: female ? "Female" : "Male" };
}

export function validateSLPhone(raw: string) {
  const digits = raw.replace(/\D/g, "");
  return /^(94)?0?7\d{8}$/.test(digits);
}

export function randomPin() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function randomId(prefix = "") {
  return prefix + Math.random().toString(36).slice(2, 8).toUpperCase();
}
