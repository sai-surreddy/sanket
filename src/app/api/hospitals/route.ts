import { NextRequest, NextResponse } from "next/server";
import type { HospitalResult, TriageTier } from "@/lib/types";

interface NominatimItem {
  place_id: number;
  osm_type?: string;
  osm_id?: number;
  lat: string;
  lon: string;
  category?: string;
  type?: string;
  name?: string;
  display_name?: string;
  address?: Record<string, string>;
}

interface OverpassElement {
  id: number;
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function isGenericName(name: string): boolean {
  const n = name.trim().toLowerCase();
  return (
    !n ||
    n === "hospital" ||
    n === "clinic" ||
    n === "medical" ||
    n === "pharmacy" ||
    n === "doctor" ||
    n === "health centre" ||
    n === "health center"
  );
}

const NON_EMERGENCY_SPECIALTIES =
  /\b(dental|dentist|orthodont|eye|ophthal|netralaya|skin|derma|cosmetic|hair|vet|veterinary|homeo|ayurved|physiotherap)\b/i;

const KURNOOL_FALLBACK: Omit<HospitalResult, "distance_km" | "directions_url">[] = [
  {
    id: "fallback-ggh-kurnool",
    name: "Government General Hospital (GGH), Kurnool",
    amenity: "hospital",
    lat: 15.8229,
    lon: 78.0358,
    address: "Budhwarpet, Kurnool, Andhra Pradesh",
    emergency_capable: true,
  },
  {
    id: "fallback-kims-kurnool",
    name: "KIMS Hospital Kurnool",
    amenity: "hospital",
    lat: 15.8152,
    lon: 78.0419,
    address: "Joharapuram Road, Kurnool, Andhra Pradesh",
    emergency_capable: true,
  },
  {
    id: "fallback-uhc-kurnool",
    name: "Urban Primary Health Centre (UPHC), Kurnool",
    amenity: "clinic",
    lat: 15.8312,
    lon: 78.0434,
    address: "Kurnool Town, Andhra Pradesh",
    emergency_capable: false,
  },
];

async function reverseGeocodeArea(lat: number, lon: number): Promise<string> {
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 3500);
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2`,
      {
        headers: { "User-Agent": "SanketTriageRouter/1.0" },
        signal: controller.signal,
      }
    );
    clearTimeout(t);
    if (!r.ok) return "";
    const j = (await r.json()) as { address?: Record<string, string> };
    const a = j.address || {};
    return (
      a.suburb ||
      a.neighbourhood ||
      a.city ||
      a.town ||
      a.village ||
      a.state_district ||
      ""
    );
  } catch {
    return "";
  }
}

async function queryNominatimFacilities(
  lat: number,
  lon: number,
  tier: TriageTier
): Promise<HospitalResult[]> {
  const delta = 0.16; // ~17km radius box
  const viewbox = `${lon - delta},${lat + delta},${lon + delta},${lat - delta}`;
  const queries = tier === "YELLOW" ? ["clinic", "hospital"] : ["hospital"];

  const responses = await Promise.all(
    queries.map(async (q) => {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 5000);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?q=${q}&format=jsonv2&addressdetails=1&limit=25&bounded=1&viewbox=${viewbox}`,
          {
            headers: { "User-Agent": "SanketTriageRouter/1.0" },
            signal: controller.signal,
          }
        );
        clearTimeout(t);
        if (!res.ok) return [] as NominatimItem[];
        return (await res.json()) as NominatimItem[];
      } catch {
        clearTimeout(t);
        return [] as NominatimItem[];
      }
    })
  );

  const results: HospitalResult[] = [];
  const seen = new Set<string>();

  for (const item of responses.flat()) {
    if (
      item.category !== "amenity" ||
      !["hospital", "clinic", "doctors"].includes(item.type || "")
    ) {
      continue;
    }

    const rawName =
      item.name?.trim() || item.display_name?.split(",")[0]?.trim() || "";
    if (isGenericName(rawName)) continue;

    const norm = rawName.toLowerCase();
    if (seen.has(norm)) continue;
    seen.add(norm);

    const elLat = Number(item.lat);
    const elLon = Number(item.lon);
    if (!Number.isFinite(elLat) || !Number.isFinite(elLon)) continue;

    const addr = item.address || {};
    const addressParts = [
      addr.road,
      addr.neighbourhood || addr.suburb,
      addr.city || addr.town || addr.village,
    ].filter(Boolean);

    const amenity = item.type === "hospital" ? "hospital" : "clinic";
    results.push({
      id: `nom-${item.place_id}`,
      name: rawName,
      amenity,
      distance_km: haversineKm(lat, lon, elLat, elLon),
      lat: elLat,
      lon: elLon,
      address: addressParts.join(", ") || "Nearby medical facility",
      emergency_capable: amenity === "hospital",
      directions_url: `https://www.google.com/maps/dir/?api=1&destination=${elLat},${elLon}`,
    });
  }

  return results;
}

async function queryOverpassFacilities(
  lat: number,
  lon: number,
  tier: TriageTier
): Promise<HospitalResult[]> {
  const query = `
[out:json][timeout:6];
(
  nwr(around:12000,${lat},${lon})["amenity"="hospital"];
  ${tier === "YELLOW" ? `nwr(around:8000,${lat},${lon})["amenity"="clinic"];` : ""}
);
out center 20;
`.trim();

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "SanketTriageRouter/1.0",
      },
      body: `data=${encodeURIComponent(query)}`,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return [];

    const data = (await res.json()) as { elements?: OverpassElement[] };
    const mapped: HospitalResult[] = [];
    const seen = new Set<string>();

    for (const el of data.elements || []) {
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      const name = el.tags?.name?.trim() || "";
      if (!elLat || !elLon || isGenericName(name)) continue;
      if (seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());

      const amenity = el.tags?.amenity === "clinic" ? "clinic" : "hospital";
      const addressParts = [
        el.tags?.["addr:street"],
        el.tags?.["addr:suburb"] || el.tags?.["addr:city"],
      ].filter(Boolean);

      mapped.push({
        id: `${el.type}-${el.id}`,
        name,
        amenity,
        distance_km: haversineKm(lat, lon, elLat, elLon),
        lat: elLat,
        lon: elLon,
        address: addressParts.join(", ") || "Nearby medical facility",
        emergency_capable:
          amenity === "hospital" || el.tags?.emergency === "yes",
        directions_url: `https://www.google.com/maps/dir/?api=1&destination=${elLat},${elLon}`,
      });
    }
    return mapped;
  } catch {
    clearTimeout(timer);
    return [];
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const lat = Number(searchParams.get("lat") ?? "15.8281");
  const lon = Number(searchParams.get("lon") ?? "78.0373");
  const tier = (searchParams.get("tier") as TriageTier) || "RED";

  const safeLat = Number.isFinite(lat) ? lat : 15.8281;
  const safeLon = Number.isFinite(lon) ? lon : 78.0373;

  const [areaName, nominatimResults] = await Promise.all([
    reverseGeocodeArea(safeLat, safeLon),
    queryNominatimFacilities(safeLat, safeLon, tier),
  ]);

  let facilities = nominatimResults;
  let source = "openstreetmap";

  if (facilities.length < 2) {
    const overpassResults = await queryOverpassFacilities(
      safeLat,
      safeLon,
      tier
    );
    const existing = new Set(facilities.map((f) => f.name.toLowerCase()));
    for (const item of overpassResults) {
      if (!existing.has(item.name.toLowerCase())) {
        facilities.push(item);
        existing.add(item.name.toLowerCase());
      }
    }
  }

  if (tier === "RED") {
    const emergencyGeneral = facilities.filter(
      (f) => !NON_EMERGENCY_SPECIALTIES.test(f.name)
    );
    if (emergencyGeneral.length > 0) {
      facilities = emergencyGeneral;
    }
  }

  facilities.sort((a, b) => {
    if (tier === "RED" && a.emergency_capable !== b.emergency_capable) {
      return a.emergency_capable ? -1 : 1;
    }
    return a.distance_km - b.distance_km;
  });

  if (facilities.length > 0) {
    return NextResponse.json({
      source,
      area_name: areaName || `${safeLat.toFixed(3)}, ${safeLon.toFixed(3)}`,
      center: { lat: safeLat, lon: safeLon },
      facilities: facilities.slice(0, 4),
    });
  }

  // Only return Kurnool fallback if coordinates are actually near Kurnool
  const distToKurnool = haversineKm(safeLat, safeLon, 15.8281, 78.0373);
  if (distToKurnool < 45) {
    const fallbackFacilities: HospitalResult[] = KURNOOL_FALLBACK.map(
      (item) => ({
        ...item,
        distance_km: haversineKm(safeLat, safeLon, item.lat, item.lon),
        directions_url: `https://www.google.com/maps/dir/?api=1&destination=${item.lat},${item.lon}`,
      })
    ).sort((a, b) => a.distance_km - b.distance_km);

    return NextResponse.json({
      source: "kurnool-fallback",
      area_name: areaName || "Kurnool",
      center: { lat: safeLat, lon: safeLon },
      facilities: fallbackFacilities,
    });
  }

  // For any other location when OSM has sparse data, return direct live Maps search for exact GPS
  const searchTerm = tier === "RED" ? "emergency+hospital" : "primary+health+centre+clinic";
  return NextResponse.json({
    source: "maps-search",
    area_name: areaName || `${safeLat.toFixed(3)}, ${safeLon.toFixed(3)}`,
    center: { lat: safeLat, lon: safeLon },
    facilities: [
      {
        id: "live-maps-search",
        name:
          tier === "RED"
            ? `Emergency Hospitals near ${areaName || "Your Location"}`
            : `Clinics & PHCs near ${areaName || "Your Location"}`,
        amenity: tier === "RED" ? "hospital" : "clinic",
        distance_km: 0,
        lat: safeLat,
        lon: safeLon,
        address: `Open Google Maps around ${safeLat.toFixed(4)}, ${safeLon.toFixed(4)}`,
        emergency_capable: true,
        directions_url: `https://www.google.com/maps/search/${searchTerm}/@${safeLat},${safeLon},14z`,
      },
    ],
  });
}
