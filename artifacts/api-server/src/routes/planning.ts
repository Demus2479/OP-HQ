import { Router } from "express";

const router = Router();

const PLANIT_BASE = "https://www.planit.org.uk/api/applics/json";
const POSTCODES_IO = "https://api.postcodes.io/postcodes";

function normaliseStatus(raw: string): "approved" | "refused" | "pending" | "withdrawn" | "other" {
  const s = (raw || "").toLowerCase();
  if (s.includes("permit") || s.includes("approv") || s.includes("grant") || s.includes("allowed")) return "approved";
  if (s.includes("refus") || s.includes("reject") || s.includes("dismiss")) return "refused";
  if (s.includes("withdraw") || s.includes("abandon")) return "withdrawn";
  if (s.includes("pending") || s.includes("current") || s.includes("received") || s.includes("valid") || s.includes("undecided")) return "pending";
  return "other";
}

async function geocodePostcode(postcode: string): Promise<{ lat: number; lng: number }> {
  const encoded = encodeURIComponent(postcode.trim().replace(/\s+/g, ""));
  const resp = await fetch(`${POSTCODES_IO}/${encoded}`, {
    headers: { Accept: "application/json" },
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Postcode lookup failed (${resp.status}): ${text}`);
  }
  const json = await resp.json();
  if (!json?.result?.latitude || !json?.result?.longitude) {
    throw new Error(`Invalid or unknown postcode: ${postcode}`);
  }
  return { lat: json.result.latitude, lng: json.result.longitude };
}

router.get("/planning/search", async (req, res) => {
  const { postcode, radius = "0.5", status, days } = req.query as Record<string, string>;

  if (!postcode) {
    res.status(400).json({ error: "postcode is required" });
    return;
  }

  let coords: { lat: number; lng: number };
  try {
    coords = await geocodePostcode(postcode);
  } catch (err: any) {
    res.status(400).json({ error: err.message || "Could not geocode postcode" });
    return;
  }

  const krad = Math.min(Math.max(parseFloat(radius) || 0.5, 0.1), 5);

  const params = new URLSearchParams({
    q_geom: `point:${coords.lng} ${coords.lat}`,
    q_krad: String(krad),
    rows: "100",
    compress: "false",
  });

  if (days && days !== "all") {
    const from = new Date();
    from.setDate(from.getDate() - parseInt(days, 10));
    params.set("q_date_start", from.toISOString().slice(0, 10));
  }

  let raw: any;
  try {
    const resp = await fetch(`${PLANIT_BASE}?${params.toString()}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "OnnPointHub/1.0",
      },
    });
    if (!resp.ok) {
      const text = await resp.text();
      res.status(502).json({ error: `Planning API returned ${resp.status}`, detail: text });
      return;
    }
    raw = await resp.json();
    if (raw?.error) {
      res.status(502).json({ error: `Planning API error: ${raw.error}` });
      return;
    }
  } catch (err: any) {
    res.status(502).json({ error: "Could not reach planning data service", detail: err.message });
    return;
  }

  const list: any[] = raw?.records ?? raw?.data ?? raw?.results ?? [];

  const results = list
    .map((app: any) => {
      const statusRaw = app.status || app.decision || "";
      const normStatus = normaliseStatus(statusRaw);
      if (status && status !== "all" && normStatus !== status) return null;

      const lat = app.lat != null ? parseFloat(app.lat) : null;
      const lng = app.lng != null ? parseFloat(app.lng) : null;

      const distanceM = (app.distance != null)
        ? (typeof app.distance === "number" ? app.distance : parseFloat(app.distance) * 1000)
        : null;

      return {
        uid: app.uid || app.id || String(Math.random()),
        reference: app.ref || app.reference || app.app_ref || app.uid || "",
        address: app.address || app.site_address || "",
        description: app.description || app.proposal || "",
        status: statusRaw || "Unknown",
        statusNorm: normStatus,
        dateReceived: app.start_date || app.date_received || app.received_date || null,
        decisionDate: app.decision_date || app.decided_date || null,
        url: app.url || null,
        distance: distanceM,
        lat: lat && !isNaN(lat) ? lat : null,
        lng: lng && !isNaN(lng) ? lng : null,
      };
    })
    .filter(Boolean);

  res.json({
    count: results.length,
    total: raw?.total ?? raw?.count ?? raw?.total_results ?? results.length,
    results,
  });
});

export default router;
