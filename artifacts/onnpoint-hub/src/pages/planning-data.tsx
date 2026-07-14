import { useState, useCallback, useEffect, useRef } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MapPin, Search, ExternalLink, FileText, AlertCircle, Loader2, Map, List, Building2, Trees, Landmark, Shield, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import "leaflet/dist/leaflet.css";

const API = import.meta.env.VITE_API_URL ?? "";

interface ConstraintResult {
  uid: string;
  reference: string;
  address: string;
  description: string;
  dataset: string;
  datasetLabel: string;
  statusNorm: string;
  dateReceived: string | null;
  url: string | null;
  lat: number | null;
  lng: number | null;
}

const DATASET_STYLES: Record<string, { bg: string; text: string; dot: string; icon: React.ReactNode }> = {
  "listed-building-outline":  { bg: "bg-amber-50",  text: "text-amber-700",  dot: "bg-amber-500",  icon: <Building2 className="h-3 w-3" /> },
  "conservation-area":        { bg: "bg-green-50",  text: "text-green-700",  dot: "bg-green-500",  icon: <Shield className="h-3 w-3" /> },
  "tree-preservation-order":  { bg: "bg-emerald-50",text: "text-emerald-700",dot: "bg-emerald-500",icon: <Trees className="h-3 w-3" /> },
  "scheduled-monument":       { bg: "bg-purple-50", text: "text-purple-700", dot: "bg-purple-500", icon: <Landmark className="h-3 w-3" /> },
  "article-4-direction-area": { bg: "bg-orange-50", text: "text-orange-700", dot: "bg-orange-500", icon: <BookOpen className="h-3 w-3" /> },
};

const DOT_COLORS: Record<string, string> = {
  "listed-building-outline":  "#d97706",
  "conservation-area":        "#16a34a",
  "tree-preservation-order":  "#059669",
  "scheduled-monument":       "#7c3aed",
  "article-4-direction-area": "#ea580c",
};

function fmtDate(d: string | null) {
  if (!d) return "—";
  try { return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); }
  catch { return d; }
}

function DatasetBadge({ dataset, label }: { dataset: string; label: string }) {
  const s = DATASET_STYLES[dataset] ?? { bg: "bg-slate-100", text: "text-slate-600", dot: "bg-slate-400", icon: null };
  return (
    <span className={cn("inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium", s.bg, s.text)}>
      {s.icon}
      {label}
    </span>
  );
}

function PlanningMap({ results, highlighted, onHighlight }: {
  results: ConstraintResult[];
  highlighted: string | null;
  onHighlight: (uid: string | null) => void;
}) {
  const mapRef = useRef<any>(null);
  const mapDivRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<Map<string, any>>(new Map());

  useEffect(() => {
    async function initMap() {
      const L = await import("leaflet");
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
        const color = DOT_COLORS[r.dataset] ?? "#94a3b8";
        const icon = L.divIcon({
          className: "",
          html: `<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:2px solid white;box-shadow:0 1px 4px rgba(0,0,0,.3)"></div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 26],
          popupAnchor: [0, -28],
        });
        const marker = L.marker([r.lat!, r.lng!], { icon })
          .addTo(mapRef.current)
          .bindPopup(`
            <div style="min-width:200px;font-family:inherit">
              <p style="font-size:11px;font-weight:600;color:${color};margin:0 0 4px">${r.datasetLabel}</p>
              <p style="font-size:12px;font-weight:600;color:#0f172a;margin:0 0 4px">${r.address}</p>
              <p style="font-size:10px;color:#64748b;margin:0 0 6px">Ref: ${r.reference}</p>
              ${r.dateReceived ? `<p style="font-size:10px;color:#64748b;margin:0 0 4px">Since: ${fmtDate(r.dateReceived)}</p>` : ""}
              ${r.url ? `<a href="${r.url}" target="_blank" rel="noopener" style="font-size:10px;color:#2563eb">View on planning.data.gov.uk →</a>` : ""}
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
    if (marker && mapRef.current) { marker.openPopup(); mapRef.current.panTo(marker.getLatLng()); }
  }, [highlighted]);

  return <div ref={mapDivRef} className="w-full h-full rounded-lg" style={{ minHeight: 400 }} />;
}

export default function PlanningDataPage() {
  const [postcode, setPostcode] = useState("");
  const [radius, setRadius] = useState("1");
  const [type, setType] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ConstraintResult[] | null>(null);
  const [total, setTotal] = useState(0);
  const [councilName, setCouncilName] = useState<string | null>(null);
  const [planItUrl, setPlanItUrl] = useState<string | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "map">("list");

  const search = useCallback(async () => {
    const pc = postcode.trim();
    if (!pc) { setError("Please enter a postcode"); return; }
    setLoading(true);
    setError(null);
    setResults(null);
    setPlanItUrl(null);
    setCouncilName(null);

    const params = new URLSearchParams({ postcode: pc, radius, type });
    try {
      const resp = await fetch(`${API}/api/planning/search?${params}`, { credentials: "include" });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json.error || `Error ${resp.status}`);
      setResults(json.results ?? []);
      setTotal(json.total ?? json.count ?? 0);
      setCouncilName(json.councilName ?? null);
      setPlanItUrl(json.planItUrl ?? null);
    } catch (e: any) {
      setError(e.message ?? "Failed to fetch planning data");
    } finally {
      setLoading(false);
    }
  }, [postcode, radius, type]);

  const handleKeyDown = (e: React.KeyboardEvent) => { if (e.key === "Enter") search(); };
  const hasMap = results && results.some(r => r.lat && r.lng);

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Planning Constraints</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Search for listed buildings, conservation areas, TPOs and other designations near any UK postcode — data from planning.data.gov.uk
          </p>
        </div>

        {/* Search panel */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="grid gap-1.5">
              <Label>UK Postcode</Label>
              <div className="relative">
                <MapPin className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <Input
                  placeholder="e.g. WV1 3HQ"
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
                min="0.1" max="10" step="0.1"
                value={radius}
                onChange={e => setRadius(e.target.value)}
                className="w-full h-2 rounded-full accent-red-700 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>0.1km</span><span>10km</span>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label>Constraint type</Label>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  <SelectItem value="listed-building-outline">Listed Buildings</SelectItem>
                  <SelectItem value="conservation-area">Conservation Areas</SelectItem>
                  <SelectItem value="tree-preservation-order">Tree Preservation Orders</SelectItem>
                  <SelectItem value="scheduled-monument">Scheduled Monuments</SelectItem>
                  <SelectItem value="article-4-direction-area">Article 4 Directions</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="mt-4 flex items-center gap-3 flex-wrap">
            <Button onClick={search} disabled={loading} className="bg-red-700 hover:bg-red-800 text-white gap-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {loading ? "Searching…" : "Search"}
            </Button>
            {results !== null && (
              <p className="text-sm text-slate-500">
                {results.length === 0
                  ? "No constraints found in this area"
                  : `${results.length} constraint${results.length !== 1 ? "s" : ""} found`}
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
                <p className="text-red-500 mt-1 text-xs">Make sure the postcode is valid (e.g. B1 1BB or WV1 3HQ)</p>
              )}
            </div>
          </div>
        )}

        {/* Planning applications links */}
        {results !== null && (planItUrl || councilName) && (
          <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-blue-900">Looking for planning applications?</p>
              <p className="text-xs text-blue-600 mt-0.5">
                {councilName ? `Search ${councilName} Council's portal` : "Search for applications by this postcode"}
              </p>
            </div>
            <div className="flex gap-2 flex-wrap">
              {planItUrl && (
                <a
                  href={planItUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-blue-200 text-blue-700 hover:bg-blue-100 rounded-lg text-xs font-medium transition-colors"
                >
                  Search on PlanIt <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          </div>
        )}

        {/* Results */}
        {results !== null && results.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-slate-700">Constraints found</p>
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

            {view === "map" && hasMap && (
              <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm" style={{ height: 520 }}>
                <PlanningMap results={results} highlighted={highlighted} onHighlight={setHighlighted} />
              </div>
            )}

            {view === "list" && (
              <div className="space-y-2">
                {results.map(r => {
                  const isHighlighted = highlighted === r.uid;
                  return (
                    <div
                      key={r.uid}
                      onClick={() => setHighlighted(r.uid)}
                      className={cn(
                        "bg-white rounded-xl border p-4 shadow-sm transition-all cursor-pointer",
                        isHighlighted ? "border-red-300 ring-1 ring-red-200" : "border-slate-200 hover:border-slate-300"
                      )}
                    >
                      <div className="flex flex-wrap items-start gap-3 justify-between mb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <DatasetBadge dataset={r.dataset} label={r.datasetLabel} />
                          <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                            {r.reference}
                          </span>
                        </div>
                        {r.url && (
                          <a
                            href={r.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={e => e.stopPropagation()}
                            className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 hover:underline shrink-0"
                          >
                            View record <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>

                      <p className="text-sm font-medium text-slate-800 mb-1">{r.address || "Unnamed designation"}</p>

                      {r.dateReceived && (
                        <div className="flex items-center gap-1.5 mt-2 text-xs text-slate-400">
                          <FileText className="h-3 w-3" />
                          <span>Designated since {fmtDate(r.dateReceived)}</span>
                        </div>
                      )}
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
            <p className="text-slate-500 font-medium">No planning constraints found in this area</p>
            <p className="text-slate-400 text-sm mt-1">Try a wider radius or different constraint type</p>
          </div>
        )}

        {/* Idle state */}
        {results === null && !loading && !error && (
          <div className="text-center py-16 bg-white rounded-xl border border-slate-200 border-dashed">
            <Search className="h-10 w-10 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 font-medium">Enter a postcode to search</p>
            <p className="text-slate-400 text-sm mt-1">
              Find listed buildings, conservation areas, TPOs, scheduled monuments and Article 4 directions near any UK postcode
            </p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
