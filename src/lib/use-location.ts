"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_CENTER } from "./mock-data";
import type { LatLng } from "./types";

type LocState = {
  position: LatLng;
  landmark: string;
  address?: string;
  source: "gps" | "manual" | "default";
  accuracy?: number;
};
const KEY = "customer-location";

/** Customer location with live browser GPS (watchPosition), reverse geocoding, and manual pin fallback. */
export function useCustomerLocation(autoRequest = false) {
  const [loc, setLoc] = useState<LocState>({ position: DEFAULT_CENTER, landmark: "", source: "default" });
  const [status, setStatus] = useState<"idle" | "locating" | "denied" | "ok">("idle");
  const [liveWatching, setLiveWatching] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const lastRevKey = useRef("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) setLoc(JSON.parse(raw));
    } catch {}
  }, []);

  const save = useCallback((next: LocState) => {
    setLoc(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  }, []);

  // Reverse-geocode current position into a readable street/town name
  useEffect(() => {
    if (loc.source === "default") return;
    const key = `${loc.position.lat.toFixed(3)},${loc.position.lng.toFixed(3)}`;
    if (key === lastRevKey.current) return;
    lastRevKey.current = key;

    const tm = setTimeout(async () => {
      try {
        const res = await fetch(`/api/geocode?lat=${loc.position.lat}&lng=${loc.position.lng}`);
        const data = (await res.json()) as { label?: string | null };
        if (data.label) {
          setLoc((prev) => {
            const next = { ...prev, address: data.label ?? undefined };
            localStorage.setItem(KEY, JSON.stringify(next));
            return next;
          });
        }
      } catch {}
    }, 450);
    return () => clearTimeout(tm);
  }, [loc.position.lat, loc.position.lng, loc.source]);

  const stopWatch = useCallback(() => {
    if (watchIdRef.current !== null && "geolocation" in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setLiveWatching(false);
  }, []);

  const requestGps = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus("denied");
      return;
    }
    setStatus("locating");
    stopWatch();
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setStatus("ok");
        setLiveWatching(true);
        setLoc((prev) => {
          const next: LocState = {
            ...prev,
            position: { lat: pos.coords.latitude, lng: pos.coords.longitude },
            accuracy: pos.coords.accuracy,
            source: "gps",
          };
          localStorage.setItem(KEY, JSON.stringify(next));
          return next;
        });
      },
      () => {
        setStatus("denied");
        setLiveWatching(false);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 }
    );
  }, [stopWatch]);

  useEffect(() => {
    if (autoRequest) requestGps();
    return () => stopWatch();
  }, [autoRequest, requestGps, stopWatch]);

  const setManual = useCallback(
    (position: LatLng, address?: string) => {
      stopWatch();
      save({ ...loc, position, address: address ?? loc.address, source: "manual", accuracy: undefined });
    },
    [loc, save, stopWatch]
  );

  const setLandmark = useCallback((landmark: string) => save({ ...loc, landmark }), [loc, save]);

  return { ...loc, status, liveWatching, requestGps, setManual, setLandmark };
}
