import { NextRequest, NextResponse } from "next/server";

const NOMINATIM = "https://nominatim.openstreetmap.org";
const PHOTON = "https://photon.komoot.io";
const HEADERS = { "User-Agent": "LankaHelp-App/1.0 (local-service-trust)" };

type PhotonFeature = {
  properties: {
    osm_id?: number;
    name?: string;
    street?: string;
    city?: string;
    county?: string;
    state?: string;
    countrycode?: string;
  };
  geometry: { coordinates: [number, number] };
};

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();
  const lat = searchParams.get("lat");
  const lng = searchParams.get("lng");

  try {
    if (q) {
      // Photon supports fast prefix/autocomplete matching; bias around Sri Lanka (7.87, 80.77)
      const pUrl = `${PHOTON}/api/?q=${encodeURIComponent(q)}&lat=7.87&lon=80.77&limit=8`;
      const pRes = await fetch(pUrl, { headers: HEADERS, next: { revalidate: 60 } });
      if (pRes.ok) {
        const pData = (await pRes.json()) as { features?: PhotonFeature[] };
        const lk = (pData.features ?? []).filter((f) => f.properties.countrycode === "LK").slice(0, 5);
        if (lk.length > 0) {
          return NextResponse.json({
            results: lk.map((f, idx) => {
              const p = f.properties;
              const parts = [p.name, p.street, p.city, p.county, p.state].filter(Boolean);
              const label = Array.from(new Set(parts)).slice(0, 3).join(", ");
              return {
                id: String(p.osm_id ?? idx),
                label: label || q,
                lat: f.geometry.coordinates[1],
                lng: f.geometry.coordinates[0],
              };
            }),
          });
        }
      }

      // Fallback to Nominatim
      const nUrl = `${NOMINATIM}/search?format=jsonv2&countrycodes=lk&limit=5&q=${encodeURIComponent(q)}`;
      const nRes = await fetch(nUrl, { headers: HEADERS, next: { revalidate: 60 } });
      if (!nRes.ok) return NextResponse.json({ results: [] });
      const nData = (await nRes.json()) as Array<{ place_id: number; display_name: string; lat: string; lon: string }>;
      return NextResponse.json({
        results: nData.map((d) => ({
          id: String(d.place_id),
          label: d.display_name.split(",").slice(0, 3).join(", "),
          lat: parseFloat(d.lat),
          lng: parseFloat(d.lon),
        })),
      });
    }

    if (lat && lng) {
      const url = `${NOMINATIM}/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
      const res = await fetch(url, { headers: HEADERS, next: { revalidate: 60 } });
      if (!res.ok) return NextResponse.json({ label: null });
      const data = (await res.json()) as { display_name?: string };
      const label = data.display_name ? data.display_name.split(",").slice(0, 3).join(", ") : null;
      return NextResponse.json({ label });
    }

    return NextResponse.json({ results: [] });
  } catch {
    return NextResponse.json({ results: [], label: null });
  }
}
