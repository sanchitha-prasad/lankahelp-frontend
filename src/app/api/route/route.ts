import { NextRequest, NextResponse } from "next/server";
import { haversineKm } from "@/lib/pricing";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const fromLat = Number(searchParams.get("fromLat"));
  const fromLng = Number(searchParams.get("fromLng"));
  const toLat = Number(searchParams.get("toLat"));
  const toLng = Number(searchParams.get("toLng"));

  if ([fromLat, fromLng, toLat, toLng].some(Number.isNaN)) {
    return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { next: { revalidate: 300 } });
    if (res.ok) {
      const data = (await res.json()) as {
        routes?: Array<{
          distance: number;
          duration: number;
          geometry: { coordinates: [number, number][] };
        }>;
      };
      const route = data.routes?.[0];
      if (route) {
        return NextResponse.json({
          distanceKm: Math.max(0.5, Number((route.distance / 1000).toFixed(1))),
          durationMin: Math.max(2, Math.round(route.duration / 60)),
          polyline: route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
        });
      }
    }
  } catch {}

  // Fallback to road-adjusted straight-line estimate
  const straight = haversineKm({ lat: fromLat, lng: fromLng }, { lat: toLat, lng: toLng });
  const estKm = Math.max(1, Number((straight * 1.25).toFixed(1)));
  return NextResponse.json({
    distanceKm: estKm,
    durationMin: Math.max(3, Math.round((estKm / 28) * 60)),
    polyline: [
      { lat: fromLat, lng: fromLng },
      { lat: toLat, lng: toLng },
    ],
  });
}
