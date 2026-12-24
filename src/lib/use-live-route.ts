"use client";

import { useEffect, useRef, useState } from "react";
import { haversineKm } from "@/lib/pricing";
import type { LatLng } from "@/lib/types";

export interface LiveRouteState {
  polyline: LatLng[];
  distanceKm: number | null;
  durationMin: number | null;
}

/**
 * Fetches an OSRM driving route from `from` to `to` and refreshes only when
 * the origin moves by >= 80m, avoiding excessive API calls during live GPS updates.
 */
export function useLiveRoute(
  from: LatLng | undefined,
  to: LatLng | undefined,
  enabled = true
): LiveRouteState {
  const [state, setState] = useState<LiveRouteState>({
    polyline: from && to ? [from, to] : [],
    distanceKm: null,
    durationMin: null,
  });
  const lastOriginRef = useRef<LatLng | null>(null);

  useEffect(() => {
    if (!enabled || !from || !to) return;

    const movedKm = lastOriginRef.current ? haversineKm(lastOriginRef.current, from) : Infinity;
    if (movedKm < 0.08) return;

    let cancelled = false;
    lastOriginRef.current = from;

    fetch(`/api/route?fromLat=${from.lat}&fromLng=${from.lng}&toLat=${to.lat}&toLng=${to.lng}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { polyline?: LatLng[]; distanceKm?: number; durationMin?: number } | null) => {
        if (cancelled || !data?.polyline?.length) return;
        setState({
          polyline: data.polyline,
          distanceKm: typeof data.distanceKm === "number" ? data.distanceKm : null,
          durationMin: typeof data.durationMin === "number" ? data.durationMin : null,
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [enabled, from?.lat, from?.lng, to?.lat, to?.lng]);

  return state;
}
