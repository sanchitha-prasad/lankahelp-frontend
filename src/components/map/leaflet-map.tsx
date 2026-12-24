"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo, useRef } from "react";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { LatLng } from "@/lib/types";

export type MapMarker = {
  id: string;
  position: LatLng;
  kind: "provider" | "provider-offline" | "customer" | "vehicle";
  label?: string;
  tooltip?: string;
  highlighted?: boolean;
  onClick?: () => void;
};

export type MapViewProps = {
  center: LatLng;
  zoom?: number;
  markers?: MapMarker[];
  userPin?: { position: LatLng; draggable?: boolean; onChange?: (p: LatLng) => void };
  route?: LatLng[];
  fitTo?: LatLng[];
  className?: string;
};

const COLORS: Record<MapMarker["kind"], string> = {
  provider: "#059669",
  "provider-offline": "#94a3b8",
  customer: "#DC2626",
  vehicle: "#1E3A8A",
};

function pinIcon(kind: MapMarker["kind"], label?: string, highlighted?: boolean) {
  const color = COLORS[kind];
  const size = highlighted ? 42 : 34;
  const ring = highlighted ? "box-shadow:0 0 0 4px rgba(30,58,138,.45),0 4px 10px rgba(0,0,0,.4);" : "box-shadow:0 2px 6px rgba(0,0,0,.35);";
  const inner =
    kind === "vehicle"
      ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>`
      : `<span style="font-size:11px;font-weight:700;color:white">${label ?? ""}</span>`;
  return L.divIcon({
    className: "map-pin",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:3px solid white;${ring}display:flex;align-items:center;justify-content:center">${inner}</div>`,
  });
}

const userIcon = L.divIcon({
  className: "map-pin",
  iconSize: [40, 40],
  iconAnchor: [20, 38],
  html: `<div style="position:relative;width:40px;height:40px">
    <span style="position:absolute;left:12px;top:26px;width:16px;height:16px;border-radius:9999px;background:rgba(220,38,38,.35);animation:ping 1.5s cubic-bezier(0,0,.2,1) infinite"></span>
    <svg width="40" height="40" viewBox="0 0 24 24" fill="#DC2626" stroke="white" stroke-width="1.5"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3" fill="white"/></svg>
  </div>`,
});

function Recenter({ center, zoom }: { center: LatLng; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([center.lat, center.lng], zoom ?? map.getZoom(), { animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng]);
  return null;
}

function FitBounds({ points }: { points: LatLng[] }) {
  const map = useMap();
  const key = points.map((p) => `${p.lat.toFixed(3)},${p.lng.toFixed(3)}`).join("|");
  useEffect(() => {
    if (points.length < 2) return;
    map.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), { padding: [48, 48], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

function InvalidateOnResize() {
  const map = useMap();
  useEffect(() => {
    const obs = new ResizeObserver(() => map.invalidateSize());
    obs.observe(map.getContainer());
    return () => obs.disconnect();
  }, [map]);
  return null;
}

function MapClickHandler({ onClick }: { onClick?: (p: LatLng) => void }) {
  useMapEvents({
    click: (e) => onClick?.({ lat: e.latlng.lat, lng: e.latlng.lng }),
  });
  return null;
}

/** Smoothly interpolates marker position changes instead of jumping on each GPS ping. */
function SmoothMarker({
  marker,
  icon,
}: {
  marker: MapMarker;
  icon: L.DivIcon;
}) {
  const markerRef = useRef<L.Marker | null>(null);
  const currentPosRef = useRef<LatLng>(marker.position);

  useEffect(() => {
    const leafletMarker = markerRef.current;
    if (!leafletMarker) {
      currentPosRef.current = marker.position;
      return;
    }

    const from = currentPosRef.current;
    const to = marker.position;
    if (from.lat === to.lat && from.lng === to.lng) return;

    const durationMs = 800;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const lat = from.lat + (to.lat - from.lat) * eased;
      const lng = from.lng + (to.lng - from.lng) * eased;
      currentPosRef.current = { lat, lng };
      leafletMarker.setLatLng([lat, lng]);
      if (t < 1) rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [marker.position.lat, marker.position.lng]);

  return (
    <Marker
      ref={markerRef}
      position={[currentPosRef.current.lat, currentPosRef.current.lng]}
      icon={icon}
      eventHandlers={marker.onClick ? { click: marker.onClick } : undefined}
    >
      {marker.tooltip && (
        <Tooltip
          permanent
          interactive
          direction="top"
          offset={[0, -20]}
          className="lanka-map-label"
          eventHandlers={marker.onClick ? { click: marker.onClick } : undefined}
        >
          <span className="cursor-pointer">{marker.tooltip}</span>
        </Tooltip>
      )}
    </Marker>
  );
}

export default function LeafletMap({ center, zoom = 14, markers = [], userPin, route, fitTo, className }: MapViewProps) {
  const icons = useMemo(() => new Map<string, L.DivIcon>(), []);
  const getIcon = (m: MapMarker) => {
    const k = `${m.kind}-${m.label ?? ""}-${m.highlighted ? "1" : "0"}`;
    if (!icons.has(k)) icons.set(k, pinIcon(m.kind, m.label, m.highlighted));
    return icons.get(k)!;
  };

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={zoom}
      className={className ?? "h-full w-full"}
      zoomControl={false}
      attributionControl
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <InvalidateOnResize />
      {userPin?.draggable && userPin.onChange && <MapClickHandler onClick={userPin.onChange} />}
      {fitTo && fitTo.length > 1 ? <FitBounds points={fitTo} /> : <Recenter center={center} zoom={zoom} />}
      {route && route.length > 1 && (
        <Polyline
          positions={route.map((p) => [p.lat, p.lng])}
          pathOptions={
            route.length > 2
              ? { color: "#2563EB", weight: 5, opacity: 0.85 }
              : { color: "#1E3A8A", weight: 4, dashArray: "8 8" }
          }
        />
      )}
      {markers.map((m) =>
        m.kind === "vehicle" ? (
          <SmoothMarker key={m.id} marker={m} icon={getIcon(m)} />
        ) : (
          <Marker
            key={m.id}
            position={[m.position.lat, m.position.lng]}
            icon={getIcon(m)}
            eventHandlers={m.onClick ? { click: m.onClick } : undefined}
          >
            {m.tooltip && (
              <Tooltip
                permanent
                interactive
                direction="top"
                offset={[0, -20]}
                className="lanka-map-label"
                eventHandlers={m.onClick ? { click: m.onClick } : undefined}
              >
                <span className="cursor-pointer">{m.tooltip}</span>
              </Tooltip>
            )}
          </Marker>
        )
      )}
      {userPin && (
        <Marker
          position={[userPin.position.lat, userPin.position.lng]}
          icon={userIcon}
          draggable={userPin.draggable}
          eventHandlers={{
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng();
              userPin.onChange?.({ lat: ll.lat, lng: ll.lng });
            },
          }}
        />
      )}
    </MapContainer>
  );
}
