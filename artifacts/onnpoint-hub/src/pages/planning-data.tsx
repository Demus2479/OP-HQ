import { useState, useCallback, useEffect, useRef } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { MapPin, Search, ExternalLink, Calendar, FileText, AlertCircle, Loader2, Map, List } from "lucide-react";
import { cn } from "@/lib/utils";
import "leaflet/dist/leaflet.css";

const API = import.meta.env.VITE_API_URL ?? "";

interface PlanningResult {
  uid: string;
  reference: string;
  address: string;
  description: string;
  status: string;
  statusNorm: "approved" | "refused" | "pending" | "withdrawn" | "other";
  dateReceived: string | null;
  decisionDate: string | null;
  url: string | null;
  distance: number | null;
  lat: number | null;
  lng: number | null;
}

const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  approved:  { bg: "bg-green-50",  text: "text-green-700",  dot: "bg-green-500" },
  refused:   { bg: "bg-red-50",    text: "text-red-700",    dot: "bg-red-500" },
  pending:   { bg: "bg-amber-50",  text: "text-amber-700",  dot: "bg-amber-400" },
  withdrawn: { bg: "bg-slate-100", text: "text-slate-600",  dot: "bg-slate-400" },
  other:     { bg: "bg-slate-100", text: "text-slate-600",  dot: "bg-slate-400" },
};

function fmtDate(d: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); }
  catch { return d; }
}

function fmtDist(m: number | null) {
  if (m === null) return null;
  return m < 1000 ? `${Math.round(m)}m` : `${(m / 1000).toFixed(2)}km`;
}

function StatusBadge({ norm, label }: { norm: string; label: string }) {
  const s = STATUS_STYLES[norm] ?? STATUS_STYLES.other;
  return (
    <span className={cn("inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium", s.bg, s.text)}>
      <span className={cn("w-1.5 h-1.5 rounded-full shrink-0", s.dot)} />
      {label}
    </span>
  );
}

function PlanningMap({ results, highlighted, onHighlight }: {
  results: PlanningResult[];
  highlighted: string | null;
  onHighlight: (uid: string | null) => void;
}) {
  const mapRef = useRef<any>(null);
  const mapDivRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<Map<string, any>>(new Map());

  useEffect(() => {
    let L: any;
    async function initMap() {
      L = await import("leaflet");
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });

      if (!mapDivRef.current || mapRef.current) return;
      mapRef.current = L.map(mapDivRef.current, { zoomControl: true });
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(mapRef.current);
    }
    initMap();
    return () => {
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
    };
  }, []);

  useEffect(() => {
    async function updateMarkers() {
      const L = await import("leaflet");
      if (!mapRef.current) return;

      markersRef.current.forEach(m => m.remove());
      markersRef.current.clear();

      const withCoords = results.filter(r => r.lat && r.lng);
      if (!withCoords.length) return;

      const bounds: [number, number][] = [];

      withCoords.forEach(r => {
        const s = STATUS_STYLES[r.statusNorm] ?? STATUS_STYLES.other;
        const dotColor = r.statusNorm === "approved" ? "#16a34a"
          : r.statusNorm === "refused" ? "#dc2626"
          : r.statusNorm === "pending" ? "#d97706"
          : "#94a3b8";

        const icon = L.divIcon({
          className: "",
          html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:${dotColor};transform:rotate(-45deg);border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,.3)"></div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 28],
          popupAnchor: [0, -30],
        });

        const marker = L.marker([r.lat!, r.lng!], { icon })
          .addTo(mapRef.current)
          .bindPopup(`
            <div style="min-width:220px;font-family:inherit">
              <p style="font-size:11px;font-weight:600;color:#0f172a;margin:0 0 4px">${r.reference || r.uid}</p>
              <p style="font-size:11px;color:#475569;margin:0 0 4px">${r.address}</p>
              <p style="font-size:10px;color:#64748b;margin:0 0 6px">${r.description.slice(0, 100)}${r.description.length > 100 ? "…" : ""}</p>
              <span style="font-size:10px;font-weight:600;color:${dotColor}">${r.status}</span>
              ${r.url ? `<br/><a href="${r.url}" target="_blank" rel="noopener" style="font-size:10px;color:#2563eb">View on council site →</a>` : ""}
            </div>
          `)
          .on("click", () => onHighlight(r.uid));

        markersRef.current.set(r.uid, marker);
        bounds.push([r.lat!, r.lng!]);
      });

      if (bounds.length > 0) {
        mapRef.current.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
      }
    }
    updateMarkers();
  }, [results]);

  useEffect(() => {
    if (!highlighted) return;
    const marker = markersRef.current.get(highlighted);
    if (marker && mapRef.current) {
      marker.openPopup();
      mapRef.current.panTo(marker.getLatLng());
    }
  }, [highlighted]);

  return (
    <div ref={mapDivRef} className="w-full h-full rounded-lg" style={{ minHeight: 400 }} />
  );
}

export default function PlanningDataPage() {
  const [postcode, setPostcode] = useState("");
  const [radius, setRadius] = useState("0.5");
  const [status, setStatus] = useState("all");
  const [days, setDays] = useState("90");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<PlanningResult[] | null>(null);
  const [total, setTotal] = useState(0);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "map">("list");

  const search = useCallback(async () => {
    const pc = postcode.trim();
    if (!pc) { setError("Please enter a postcode"); return; }
    setLoading(true);
    setError(null);
    setResults(null);

    const params = new URLSearchParams({ postcode: pc, radius, status, days });
    try {
      const resp = await fetch(`${API}/api/planning/search?${params}`, { credentials: "include" });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || `Error ${resp.status}`);
      setResults(json.results ?? []);
      setTotal(json.total ?? json.count ?? 0);
    } catch (e: any) {
      setError(e.message ?? "Failed to fetch planning data");
    } finally {
      setLoading(false);
    }
  }, [postcode, radius, status, days]);

  const handleKeyDown = (e: React.KeyboardEvent) => { if (e.key === "Enter") search(); };

  const hasMap = results && results.some(r => r.lat && r.lng);

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Planning Data</h1>
          <p className="text-sm text-slate-500 mt-0.5">Search UK planning applications by postcode — powered by PlanIt</p>
        </div>

        {/* Search panel */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
            <div className="grid gap-1.5">
              <Label>UK Postcode</Label>
              <div className="relative">
                <MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="e.g. SW1A 2AA"
                  value={postcode}
                  onChange={e => setPostcode(e.target.value.toUpperCase())}
                  onKeyDown={handleKeyDown}
                  className="pl-8 uppercase"
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label>Radius — {radius} km</Label>
              <input
                type="range"
                min="0.1" max="5" step="0.1"
                value={radius}
                onChange={e => setRadius(e.target.value)}
                className="w-full h-2 rounded-full accent-red-700 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>0.1km</span><span>5km</span>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="refused">Refused</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="withdrawn">Withdrawn</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-1.5">
              <Label>Date range</Label>
              <Select value={days} onValueChange={setDays}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All time</SelectItem>
                  <SelectItem value="30">Last 30 days</SelectItem>
                  <SelectItem value="90">Last 90 days</SelectItem>
                  <SelectItem value="365">Last 12 months</SelectItem>
                  <SelectItem value="1825">Last 5 years</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <Button onClick={search} disabled={loading} className="bg-red-700 hover:bg-red-800 text-white gap-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {loading ? "Searching…" : "Search"}
            </Button>
            {results !== null && (
              <p className="text-sm text-slate-500">
                {results.length === 0 ? "No results found" : `Showing ${results.length}${total > results.length ? ` of ${total}` : ""} application${results.length !== 1 ? "s" : ""}`}
              </p>
            )}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium">Search failed</p>
              <p className="text-red-600 mt-0.5">{error}</p>
              {error.toLowerCase().includes("postcode") && (
                <p className="text-red-500 mt-1 text-xs">Make sure the postcode is valid (e.g. B1 1BB or SW1A 2AA)</p>
              )}
            </div>
          </div>
        )}

        {/* Results */}
        {results !== null && results.length > 0 && (
          <div className="space-y-3">
            {/* View toggle */}
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-700">Results</p>
              {hasMap && (
                <div className="flex rounded-md border border-slate-200 overflow-hidden text-xs">
                  <button
                    onClick={() => setView("list")}
                    className={cn("flex items-center gap-1.5 px-3 py-1.5 transition-colors", view === "list" ? "bg-red-700 text-white" : "text-slate-600 hover:bg-slate-50")}
                  >
                    <List className="h-3.5 w-3.5" /> List
                  </button>
                  <button
                    onClick={() => setView("map")}
                    className={cn("flex items-center gap-1.5 px-3 py-1.5 transition-colors", view === "map" ? "bg-red-700 text-white" : "text-slate-600 hover:bg-slate-50")}
                  >
                    <Map className="h-3.5 w-3.5" /> Map
                  </button>
                </div>
              )}
            </div>

            {/* Map view */}
            {view === "map" && hasMap && (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm" style={{ height: 520 }}>
                <PlanningMap results={results} highlighted={highlighted} onHighlight={setHighlighted} />
              </div>
            )}

            {/* List view */}
            {view === "list" && (
              <div className="space-y-2">
                {results.map(r => {
                  const isHighlighted = highlighted === r.uid;
                  return (
                    <div
                      key={r.uid}
                      onClick={() => { setHighlighted(r.uid); }}
                      className={cn(
                        "bg-white rounded-xl border p-4 shadow-sm transition-all cursor-pointer",
                        isHighlighted ? "border-red-300 ring-1 ring-red-200" : "border-slate-200 hover:border-slate-300"
                      )}
                    >
                      <div className="flex flex-wrap items-start gap-3 justify-between mb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                            {r.reference || r.uid}
                          </span>
                          <StatusBadge norm={r.statusNorm} label={r.status} />
                          {r.distance !== null && (
                            <span className="text-xs text-slate-400 flex items-center gap-1">
                              <MapPin className="h-3 w-3" /> {fmtDist(r.distance)}
                            </span>
                          )}
                        </div>
                        {r.url && (
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                            className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 hover:underline shrink-0"
                          >
                            Council page <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <p className="text-sm font-medium text-slate-800 mb-1">{r.address || "Address unavailable"}</p>
                      <p className="text-sm text-slate-500 leading-relaxed line-clamp-2">{r.description || "No description"}</p>

                      <div className="flex flex-wrap gap-4 mt-3 pt-2 border-t border-slate-100">
                        {r.dateReceived && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-400">
                            <FileText className="h-3 w-3" />
                            <span>Received {fmtDate(r.dateReceived)}</span>
                          </div>
                        )}
                        {r.decisionDate && (
                          <div className="flex items-center gap-1.5 text-xs text-slate-400">
                            <Calendar className="h-3 w-3" />
                            <span>Decision {fmtDate(r.decisionDate)}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Empty state */}
        {results !== null && results.length === 0 && !error && (
          <div className="text-center py-16 bg-white rounded-xl border border-slate-200">
            <MapPin className="h-10 w-10 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 font-medium">No planning applications found</p>
            <p className="text-slate-400 text-sm mt-1">Try a wider radius, different date range, or remove status filters</p>
          </div>
        )}

        {/* Idle state */}
        {results === null && !loading && !error && (
          <div className="text-center py-16 bg-white rounded-xl border border-slate-200 border-dashed">
            <Search className="h-10 w-10 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 font-medium">Enter a postcode to search</p>
            <p className="text-slate-400 text-sm mt-1">Search planning applications within a radius of any UK postcode</p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
