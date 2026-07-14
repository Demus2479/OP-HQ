import { Router } from "express";

const router = Router();

const PLANNING_DATA_BASE = "https://www.planning.data.gov.uk/entity.json";
const POSTCODES_IO = "https://api.postcodes.io/postcodes";

const DATASETS = [
  { id: "listed-building-outline",   label: "Listed Building",         statusNorm: "listed"       },
  { id: "conservation-area",         label: "Conservation Area",       statusNorm: "conservation" },
  { id: "tree-preservation-order",   label: "Tree Preservation Order", statusNorm: "tpo"          },
  { id: "scheduled-monument",        label: "Scheduled Monument",      statusNorm: "monument"     },
  { id: "article-4-direction-area",  label: "Article 4 Direction",     statusNorm: "article4"     },
] as const;

type DatasetId = typeof DATASETS[number]["id"];

async function geocodePostcode(postcode: string): Promise<{
  lat: number; lng: number; district: string;
}> {
  const encoded = encodeURIComponent(postcode.trim().replace(/\s+/g, ""));
  const resp = await fetch(`${POSTCODES_IO}/${encoded}`, {
    headers: { Accept: "application/json" },
  });

  if (resp.status === 404) {
    const json: any = await resp.json().catch(() => null);
    if (json?.terminated?.latitude && json?.terminated?.longitude) {
      return {
        lat: json.terminated.latitude,
        lng: json.terminated.longitude,
        district: "",
      };
    }
    throw new Error(`Postcode not found: ${postcode}`);
  }

  if (!resp.ok) {
    throw new Error(`Postcode lookup failed (${resp.status})`);
  }

  const json: any = await resp.json();
  const r = json?.result;
  if (!r?.latitude || !r?.longitude) throw new Error(`Invalid or unknown postcode: ${postcode}`);
  return {
    lat: r.latitude,
    lng: r.longitude,
    district: r.admin_district || "",
  };
}

function buildPolygon(lat: number, lng: number, radiusKm: number): string {
  const dLat = radiusKm / 111;
  const dLng = radiusKm / (111 * Math.cos((lat * Math.PI) / 180));
  const swLat = lat - dLat, neLat = lat + dLat;
  const swLng = lng - dLng, neLng = lng + dLng;
  return `POLYGON((${swLng}%20${swLat},${neLng}%20${swLat},${neLng}%20${neLat},${swLng}%20${neLat},${swLng}%20${swLat}))`;
}

function parsePoint(pointStr: string): { lat: number; lng: number } | null {
  if (!pointStr) return null;
  const m = pointStr.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
  if (!m) return null;
  return { lng: parseFloat(m[1]), lat: parseFloat(m[2]) };
}

router.get("/planning/search", async (req, res) => {
  const { postcode, radius = "1", type } = req.query as Record<string, string>;

  if (!postcode) {
    res.status(400).json({ error: "postcode is required" });
    return;
  }

  let coords: { lat: number; lng: number; district: string };
  try {
    coords = await geocodePostcode(postcode);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Could not geocode postcode" });
    return;
  }

  const krad = Math.min(Math.max(parseFloat(radius) || 1, 0.1), 10);
  const polygon = buildPolygon(coords.lat, coords.lng, krad);

  const datasetsToQuery = (type && type !== "all")
    ? DATASETS.filter(d => d.id === type)
    : [...DATASETS];

  const allResults: any[] = [];

  await Promise.all(
    datasetsToQuery.map(async (dataset) => {
      try {
        const url = `${PLANNING_DATA_BASE}?geometry=${polygon}&geometry_relation=intersects&dataset=${dataset.id}&entries=current&limit=50`;
        const resp = await fetch(url, { headers: { Accept: "application/json" } });
        if (!resp.ok) return;
        const data: any = await resp.json();
        const entities: any[] = data?.entities ?? [];

        for (const e of entities) {
          const pt = parsePoint(e.point ?? "");
          allResults.push({
            uid: String(e.entity),
            reference: e.reference || String(e.entity),
            address: e.name || e.reference || "Unnamed",
            description: dataset.label,
            dataset: dataset.id,
            datasetLabel: dataset.label,
            statusNorm: dataset.statusNorm,
            dateReceived: e["start-date"] || e["entry-date"] || null,
            url: `https://www.planning.data.gov.uk/entity/${e.entity}`,
            lat: pt?.lat ?? null,
            lng: pt?.lng ?? null,
          });
        }
      } catch (_) {
        /* ignore individual dataset failures */
      }
    }),
  );

  const planItUrl = `https://www.planit.org.uk/applications/nearby?lat=${coords.lat}&lng=${coords.lng}&krad=${krad}`;

  res.json({
    count: allResults.length,
    total: allResults.length,
    results: allResults,
    councilName: coords.district || null,
    planItUrl,
    lat: coords.lat,
    lng: coords.lng,
  });
});

export default router;
