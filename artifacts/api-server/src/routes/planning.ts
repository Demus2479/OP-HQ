import { Router } from "express";

const router = Router();
const POSTCODES_IO = "https://api.postcodes.io/postcodes";
const PLANIT_API = "https://www.planit.org.uk/api/applics/json";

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

/* Proxy PlanIt search through the server to avoid browser CORS restrictions */
router.get("/planning/search", async (req, res) => {
  const { lat, lng, krad, date_start } = req.query as Record<string, string>;
  if (!lat || !lng) { res.status(400).json({ error: "lat and lng are required" }); return; }

  try {
    let url = `${PLANIT_API}?q_geom=point:${encodeURIComponent(lng)}+${encodeURIComponent(lat)}&q_krad=${encodeURIComponent(krad || "0.5")}&rows=100&compress=false`;
    if (date_start) url += `&q_date_start=${encodeURIComponent(date_start)}`;

    const planResp = await fetch(url, { headers: { Accept: "application/json" } });
    if (!planResp.ok) {
      const txt = await planResp.text().catch(() => "");
      res.status(502).json({ error: `PlanIt returned ${planResp.status}${txt ? `: ${txt.slice(0, 120)}` : ""}` });
      return;
    }
    const data = await planResp.json();
    res.json(data);
  } catch (err: any) {
    res.status(502).json({ error: err.message || "Failed to fetch from PlanIt" });
  }
});

export default router;
