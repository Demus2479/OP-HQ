import { Router } from "express";

const router = Router();

const PLANIT_BASE = "https://api.planit.org.uk/v3";

function normaliseStatus(raw: string): "approved" | "refused" | "pending" | "withdrawn" | "other" {
  const s = (raw || "").toLowerCase();
  if (s.includes("permit") || s.includes("approv") || s.includes("grant") || s.includes("allowed")) return "approved";
  if (s.includes("refus") || s.includes("reject") || s.includes("dismiss")) return "refused";
  if (s.includes("withdraw") || s.includes("abandon")) return "withdrawn";
  if (s.includes("pending") || s.includes("current") || s.includes("received") || s.includes("valid") || s.includes("undecided")) return "pending";
  return "other";
}

router.get("/planning/search", async (req, res) => {
  const { postcode, radius = "0.5", status, days } = req.query as Record<string, string>;

  if (!postcode) {
    res.status(400).json({ error: "postcode is required" });
    return;
  }

  const radiusMetres = Math.min(Math.round(parseFloat(radius) * 1000), 5000);

  const params = new URLSearchParams({
    postcode: postcode.trim(),
    radius: String(radiusMetres),
    limit: "100",
  });

  if (days && days !== "all") {
    const from = new Date();
    from.setDate(from.getDate() - parseInt(days, 10));
    params.set("q_date_start", from.toISOString().slice(0, 10));
  }

  const apiKey = process.env.PLANNING_API_KEY;
  if (apiKey) params.set("key", apiKey);

  let raw: any;
  try {
    const resp = await fetch(`${PLANIT_BASE}/applications?${params.toString()}`, {
      headers: { Accept: "application/json" },
    });
    if (!resp.ok) {
      const text = await resp.text();
      res.status(502).json({ error: `Planning API returned ${resp.status}`, detail: text });
      return;
    }
    raw = await resp.json();
  } catch (err: any) {
    res.status(502).json({ error: "Could not reach planning data service", detail: err.message });
    return;
  }

  const list: any[] = raw?.data?.application_list ?? raw?.data ?? raw?.results ?? [];

  const results = list
    .map((app: any) => {
      const normStatus = normaliseStatus(app.status || app.decision || "");
      if (status && status !== "all" && normStatus !== status) return null;
      return {
        uid: app.uid || app.id || "",
        reference: app.reference || app.app_ref || app.uid || "",
        address: app.address || app.site_address || "",
        description: app.description || app.proposal || "",
        status: app.status || app.decision || "Unknown",
        statusNorm: normStatus,
        dateReceived: app.date_received || app.received_date || null,
        decisionDate: app.decision_date || app.decided_date || null,
        url: app.url || app.appeal_url || null,
        distance: typeof app.distance === "number" ? app.distance : null,
        lat: app.geom ? app.geom.coordinates?.[1] : (app.lat || null),
        lng: app.geom ? app.geom.coordinates?.[0] : (app.lng || null),
      };
    })
    .filter(Boolean);

  res.json({ count: results.length, total: raw?.total_results ?? raw?.count ?? results.length, results });
});

export default router;
