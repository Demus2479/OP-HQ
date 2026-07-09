// IH124 UK Hydrological Regions, Soil Classes, growth factors and formula
// Calibrated from Site3D: Region 4, Soil 3, A=0.01ha, SAAR=670mm → QBAR=0.030 l/s
// Derivation: BASE_K = QBAR_m3s / (A_km2^0.89 × SAAR^1.17) = 3e-5 / 0.5577 = 5.38e-5

// ─── SoilGrids v2.0 (ISRIC) soil lookup ──────────────────────────────────────
//
// API: https://rest.isric.org/soilgrids/v2.0/properties/query
// Returns clay & sand content from 0–5cm depth. d_factor converts raw integer
// to percentage: clay_% = rawValue / d_factor (typically d_factor = 10).
//
// HOST class mapping from clay %:
//   < 8% clay + >75% sand → Class 1 (very coarse / chalk-like drainage)
//   8–18% clay            → Class 2 (sandy, freely draining)
//   18–28% clay           → Class 3 (loam, moderate — the most common)
//   28–42% clay           → Class 4 (clay loam, slowly permeable)
//   > 42% clay            → Class 5 (heavy clay / peat)
//
// Note: Class 1 strictly requires chalk/oolite bedrock (not just sandy topsoil).
// The BGS geology WMS can confirm but requires a separate call. SoilGrids alone
// is sufficient for Classes 2–5 and gives a strong signal for Class 1 candidates.

export interface SoilLookupResult {
  soilIndex: number;
  clayPct: number;
  sandPct: number;
  confidence: "api" | "fallback";
  source: string;
  note?: string;
}

export async function fetchSoilClass(lat: number, lon: number): Promise<SoilLookupResult> {
  const url =
    `https://rest.isric.org/soilgrids/v2.0/properties/query` +
    `?lon=${lon.toFixed(5)}&lat=${lat.toFixed(5)}` +
    `&property=clay&property=sand&depth=0-5cm&value=mean`;

  const resp = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10000),
  });

  if (!resp.ok) throw new Error(`SoilGrids ${resp.status}`);

  const data = await resp.json();
  const layers: any[] = data?.properties?.layers ?? [];

  const clayLayer = layers.find((l: any) => l.name === "clay");
  const sandLayer = layers.find((l: any) => l.name === "sand");

  const clayRaw = clayLayer?.depths?.[0]?.values?.mean;
  const sandRaw = sandLayer?.depths?.[0]?.values?.mean;
  if (clayRaw == null) throw new Error("No clay data returned");

  const dClay = clayLayer?.unit_measure?.d_factor ?? 10;
  const dSand = sandLayer?.unit_measure?.d_factor ?? 10;
  const clayPct = clayRaw / dClay;
  const sandPct = sandRaw != null ? sandRaw / dSand : 50;

  let soilIndex: number;
  let note: string | undefined;
  if (clayPct < 8 && sandPct > 75) {
    soilIndex = 1;
    note = "Very coarse soil — confirm chalk/limestone geology with BGS for Class 1";
  } else if (clayPct < 18) {
    soilIndex = 2;
  } else if (clayPct < 28) {
    soilIndex = 3;
  } else if (clayPct < 42) {
    soilIndex = 4;
  } else {
    soilIndex = 5;
  }

  return {
    soilIndex,
    clayPct: Math.round(clayPct * 10) / 10,
    sandPct: Math.round(sandPct * 10) / 10,
    confidence: "api",
    source: "SoilGrids v2.0 (ISRIC)",
    note,
  };
}

export interface IH124Region {
  id: number;
  name: string;
  description: string;
  regionalFactor: number;
  growthFactors: Record<number, number>;
}

export interface SoilClass {
  id: number;
  name: string;
  description: string;
  factor: number;
}

// Calibrated base constant (Region 4, Soil 3)
const BASE_K = 5.38e-5;

// Return periods for the table
export const GF_RETURN_PERIODS = [1, 2, 5, 10, 30, 100, 200] as const;
export const GF_LABELS: Record<number, string> = {
  1: "1 in 1 Year",
  2: "1 in 2 Year",
  5: "1 in 5 Year",
  10: "1 in 10 Year",
  30: "1 in 30 Year",
  100: "1 in 100 Year",
  200: "1 in 200 Year",
};

// IH124 Soil Classes (HOST classification simplified to 5 classes)
export const SOIL_CLASSES: SoilClass[] = [
  { id: 1, name: "Class 1", description: "Chalk, oolitic limestone — very high permeability", factor: 0.15 },
  { id: 2, name: "Class 2", description: "Sandy / well-drained soils — high permeability", factor: 0.35 },
  { id: 3, name: "Class 3", description: "Loam / balanced soils — moderate permeability", factor: 1.00 },
  { id: 4, name: "Class 4", description: "Clay loam / slowly permeable — low permeability", factor: 2.50 },
  { id: 5, name: "Class 5", description: "Heavy clay / peat — very low permeability", factor: 5.50 },
];

// IH124 Hydrological Regions
// Growth factors for Region 4 are verified against Site3D.
// Other regions are derived from IH124 Table B3 / FSR regional analysis.
export const IH124_REGIONS: IH124Region[] = [
  {
    id: 1,
    name: "Region 1 — NW & N Scotland",
    description: "North West and North Scotland (very high rainfall)",
    regionalFactor: 3.8,
    growthFactors: { 1: 0.62, 2: 0.80, 5: 1.20, 10: 1.52, 30: 2.18, 100: 3.18, 200: 3.90 },
  },
  {
    id: 2,
    name: "Region 2 — E & SE Scotland",
    description: "East and South East Scotland",
    regionalFactor: 2.2,
    growthFactors: { 1: 0.70, 2: 0.88, 5: 1.26, 10: 1.56, 30: 2.12, 100: 2.98, 200: 3.62 },
  },
  {
    id: 3,
    name: "Region 3 — N England",
    description: "Northern England (NE Pennines, Northumberland)",
    regionalFactor: 2.0,
    growthFactors: { 1: 0.78, 2: 0.94, 5: 1.30, 10: 1.57, 30: 2.05, 100: 2.75, 200: 3.30 },
  },
  {
    id: 4,
    name: "Region 4 — East & Central Midlands",
    description: "East and Central Midlands — calibrated from Site3D",
    regionalFactor: 1.0,
    growthFactors: { 1: 0.83, 2: 0.99, 5: 1.35, 10: 1.60, 30: 2.00, 100: 2.57, 200: 3.04 },
  },
  {
    id: 5,
    name: "Region 5 — East Anglia",
    description: "East Anglia — lowest rainfall in England",
    regionalFactor: 0.65,
    growthFactors: { 1: 0.88, 2: 1.03, 5: 1.38, 10: 1.62, 30: 2.02, 100: 2.56, 200: 3.02 },
  },
  {
    id: 6,
    name: "Region 6 — SE England",
    description: "South East England (Kent, Surrey, Sussex)",
    regionalFactor: 0.80,
    growthFactors: { 1: 0.86, 2: 1.01, 5: 1.37, 10: 1.62, 30: 2.06, 100: 2.64, 200: 3.12 },
  },
  {
    id: 7,
    name: "Region 7 — S England",
    description: "South England (Hants, Dorset, Wilts)",
    regionalFactor: 0.90,
    growthFactors: { 1: 0.85, 2: 1.00, 5: 1.36, 10: 1.61, 30: 2.05, 100: 2.64, 200: 3.14 },
  },
  {
    id: 8,
    name: "Region 8 — SW England & S Wales",
    description: "South West England and South Wales (high rainfall)",
    regionalFactor: 2.0,
    growthFactors: { 1: 0.74, 2: 0.91, 5: 1.28, 10: 1.57, 30: 2.08, 100: 2.84, 200: 3.42 },
  },
  {
    id: 9,
    name: "Region 9 — N Wales & W Midlands",
    description: "North Wales, Shropshire and West Midlands",
    regionalFactor: 1.6,
    growthFactors: { 1: 0.77, 2: 0.93, 5: 1.29, 10: 1.57, 30: 2.05, 100: 2.72, 200: 3.28 },
  },
  {
    id: 10,
    name: "Region 10 — N Ireland",
    description: "Northern Ireland",
    regionalFactor: 2.1,
    growthFactors: { 1: 0.72, 2: 0.89, 5: 1.27, 10: 1.56, 30: 2.10, 100: 2.90, 200: 3.50 },
  },
];

// Calculate QBAR (m³/s) using IH124 method
// Formula: QBAR = BASE_K × regionalFactor × soilFactor × A_km2^0.89 × SAAR^1.17
export function calcQbar(area_ha: number, saar_mm: number, regionId: number, soilIndex: number): number {
  const region = IH124_REGIONS.find(r => r.id === regionId) ?? IH124_REGIONS[3];
  const soil = SOIL_CLASSES.find(s => s.id === soilIndex) ?? SOIL_CLASSES[2];
  const area_km2 = area_ha / 100;
  return BASE_K * region.regionalFactor * soil.factor * Math.pow(area_km2, 0.89) * Math.pow(saar_mm, 1.17);
}

// Calculate all flows for the return period table
export function calcAllFlows(area_ha: number, saar_mm: number, regionId: number, soilIndex: number, cc_pct: number) {
  const region = IH124_REGIONS.find(r => r.id === regionId) ?? IH124_REGIONS[3];
  const soil = SOIL_CLASSES.find(s => s.id === soilIndex) ?? SOIL_CLASSES[2];
  const qbar = calcQbar(area_ha, saar_mm, regionId, soilIndex);
  const qbarLs = qbar * 1000;
  const flows = GF_RETURN_PERIODS.map(T => {
    const gf = region.growthFactors[T] ?? 1;
    const qls = qbarLs * gf;
    return { T, label: GF_LABELS[T], gf, qls, qSpecific: qls / area_ha };
  });
  const gf100 = region.growthFactors[100] ?? 2.57;
  const q100ls = qbarLs * gf100;
  const qCC = q100ls * (1 + cc_pct / 100);
  return { qbar, qbarLs, flows, qCC, qCCSpecific: qCC / area_ha, region, soil };
}

// Estimate SAAR (mm) from WGS84 coordinates using simplified UK rainfall model
export function estimateSAAR(lat: number, lon: number): number {
  let saar = 620; // baseline: SE England

  // Western exposure — primary driver of UK rainfall
  if (lon < -1) saar += (-1 - lon) * 90;
  if (lon < -3) saar += (-3 - lon) * 60;
  if (lon < -5) saar += (-5 - lon) * 100;

  // Scottish Highlands — large orographic boost
  if (lat > 56 && lon < -4) saar += 900;
  else if (lat > 55 && lon < -4.5) saar += 500;
  else if (lat > 55.5 && lon < -3.5) saar += 200;

  // NW England / Lake District (significant orographic)
  if (lat > 53.5 && lat < 55 && lon < -2.5) saar += (-2.5 - lon) * 180;

  // N Wales / Snowdonia
  if (lat > 52.5 && lat < 53.5 && lon < -3.5) saar += 400;

  // S Wales
  if (lat > 51.5 && lat < 52.5 && lon < -3) saar += 300;

  // SW England (Dartmoor / Exmoor / Cornwall)
  if (lat < 51.5 && lon < -3.5) saar += 350;

  // Latitude: slight increase north
  saar += (lat - 51.5) * 12;

  // East Anglia cap — driest area in UK
  if (lon > 0.5 && lat < 53) saar = Math.min(saar, 580);
  else if (lon > 0 && lat < 52.5) saar = Math.min(saar, 620);

  return Math.round(Math.max(540, Math.min(2500, saar)) / 10) * 10;
}

// Detect IH124 hydrological region from WGS84 coordinates
export function detectRegion(lat: number, lon: number): number {
  // N Ireland
  if (lon < -5.5 && lat > 54 && lat < 55.5) return 10;

  // Scotland
  if (lat >= 57.5 || (lat >= 56 && lon < -5)) return 1;
  if (lat >= 56 && lon < -3.5) return 1;
  if (lat >= 55.5) {
    if (lon < -3) return 2;
    return 3;
  }

  // NE England
  if (lat >= 54.5) {
    if (lon < -1.5) return 3;
    return 3;
  }

  // N England / Pennines
  if (lat >= 53.5) {
    if (lon < -2.5) return 3;
    if (lon < -1.5) return 4;
    return 4;
  }

  // Wales + W Midlands
  if (lat >= 52.5) {
    if (lon < -4) return 8;
    if (lon < -3) return 9;
    if (lon > 1) return 5;
    return 4;
  }

  // South Wales
  if (lat >= 51.5 && lon < -3) return 8;

  // East Anglia
  if (lon > 0.5 && lat > 51.5) return 5;

  // SE England
  if (lon > -1 && lat > 51) return 6;

  // SW England
  if (lon < -3.5) return 8;

  // S England
  return 7;
}
