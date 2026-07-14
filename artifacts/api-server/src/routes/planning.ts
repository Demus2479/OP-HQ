import { Router } from "express";

const router = Router();
const POSTCODES_IO = "https://api.postcodes.io/postcodes";

async function geocodePostcode(postcode: string): Promise<{ lat: number; lng: number; district: string }> {
  const encoded = encodeURIComponent(postcode.trim().replace(/\s+/g, ""));
  const resp = await fetch(`${POSTCODES_IO}/${encoded}`, { headers: { Accept: "application/json" } });

  if (resp.status === 404) {
    const json: any = await resp.json().catch(() => null);
    if (json?.terminated?.latitude && json?.terminated?.longitude) {
      return { lat: json.terminated.latitude, lng: json.terminated.longitude, district: "" };
    }
    throw new Error(`Postcode not found: ${postcode}`);
  }
  if (!resp.ok) throw new Error(`Postcode lookup failed (${resp.status})`);

  const json: any = await resp.json();
  const r = json?.result;
  if (!r?.latitude || !r?.longitude) throw new Error(`Invalid or unknown postcode: ${postcode}`);
  return { lat: r.latitude, lng: r.longitude, district: r.admin_district || "" };
}

/* Geocode only — the browser calls PlanIt directly to bypass server-side IP blocks */
router.get("/planning/geocode", async (req, res) => {
  const { postcode } = req.query as Record<string, string>;
  if (!postcode) { res.status(400).json({ error: "postcode is required" }); return; }
  try {
    const coords = await geocodePostcode(postcode);
    res.json(coords);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Could not geocode postcode" });
  }
});

export default router;
