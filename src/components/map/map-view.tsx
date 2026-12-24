"use client";

import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import type { MapViewProps } from "./leaflet-map";

export type { MapMarker, MapViewProps } from "./leaflet-map";

/** Client-only Leaflet map (OpenStreetMap tiles – swappable to Google Maps / Mapbox later). */
export const MapView = dynamic<MapViewProps>(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => <Skeleton className="h-full w-full rounded-none" />,
});
