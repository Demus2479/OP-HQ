import { useState, useCallback } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Calculator, FileText, Save, FolderOpen, Trash2, ChevronDown, ChevronUp,
  Info, Download, CheckCircle2, AlertCircle, Loader2,
} from "lucide-react";
import { generateCalcPdf, loadLogoAsDataUrl, type CalcPdfData } from "@/lib/generateCalcPdf";

const API = import.meta.env.VITE_API_URL ?? "";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt(n: number, dp = 3) { return Number.isFinite(n) ? n.toFixed(dp) : "—"; }
function num(s: string) { const v = parseFloat(s); return Number.isFinite(v) ? v : 0; }

// ─── Types ────────────────────────────────────────────────────────────────────

type CalcType = "greenfield" | "brownfield" | "infiltration" | "foul-drain" | "cesspool";

interface SavedProject {
  id: number;
  name: string;
  site_address: string | null;
  postcode: string | null;
  project_ref: string | null;
  notes: string | null;
  calculator_type: string;
  inputs_json: Record<string, unknown> | null;
  results_json: Record<string, unknown> | null;
  updated_at: string;
}

// ─── Calculator definitions ───────────────────────────────────────────────────

const CALC_DEFS: { id: CalcType; label: string; shortLabel: string; description: string }[] = [
  { id: "greenfield", label: "Greenfield Runoff Rate", shortLabel: "Greenfield", description: "IH124 methodology for calculating pre-development peak runoff rates — used as SuDS targets." },
  { id: "brownfield", label: "Brownfield Runoff (MRM)", shortLabel: "Brownfield MRM", description: "Modified Rational Method for existing developed sites using user-supplied FEH rainfall intensity." },
  { id: "infiltration", label: "Infiltration Rate", shortLabel: "Infiltration", description: "Convert percolation test results to hydraulic conductivity using BRE Digest 365 methodology." },
  { id: "foul-drain", label: "Foul Drain Size (Part H)", shortLabel: "Foul Drain", description: "Pipe sizing for foul drainage using Building Regulations Approved Document H." },
  { id: "cesspool", label: "Cesspool Size (Part H)", shortLabel: "Cesspool", description: "Minimum cesspool capacity from Building Regulations Approved Document H Table 4." },
];

// ─── Greenfield Calculator ────────────────────────────────────────────────────

const GF_GROWTH = [
  { T: 1, label: "1 in 1 Year", gf: 0.357 },
  { T: 2, label: "1 in 2 Year", gf: 0.619 },
  { T: 5, label: "1 in 5 Year", gf: 1.147 },
  { T: 10, label: "1 in 10 Year", gf: 1.659 },
  { T: 30, label: "1 in 30 Year", gf: 2.509 },
  { T: 100, label: "1 in 100 Year", gf: 3.370 },
];

function calcGreenfield(area_ha: number, saar: number, cc_pct: number) {
  const aKm2 = area_ha / 100;
  const qbar = 0.00108 * Math.pow(aKm2, 0.89) * Math.pow(saar, 1.17);
  const flows = GF_GROWTH.map(({ T, label, gf }) => {
    const qls = qbar * gf * 1000;
    return { T, label, gf, qls, qSpecific: qls / area_ha };
  });
  const q100ls = qbar * 3.370 * 1000;
  const qCC = q100ls * (1 + cc_pct / 100);
  return { qbar, qbarLs: qbar * 1000, flows, qCC, qCCSpecific: qCC / area_ha };
}

function GreenfieldCalc({ project, onSave }: { project: ProjectState; onSave: (inputs: Record<string, unknown>, results: Record<string, unknown>) => void }) {
  const [inputs, setInputs] = useState({ area: "", saar: "800", cc: "40" });
  const [result, setResult] = useState<ReturnType<typeof calcGreenfield> | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  const set = (k: keyof typeof inputs) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setInputs(v => ({ ...v, [k]: e.target.value }));

  function calculate() {
    const area = num(inputs.area);
    const saar = num(inputs.saar);
    const cc = num(inputs.cc);
    if (!area || !saar) { toast.error("Enter catchment area and SAAR"); return; }
    if (area <= 0 || saar <= 0) { toast.error("Values must be greater than zero"); return; }
    const r = calcGreenfield(area, saar, cc);
    setResult(r);
    toast.success("Calculation complete");
  }

  async function handlePdf() {
    if (!result) return;
    setPdfLoading(true);
    try {
      const logo = await loadLogoAsDataUrl();
      const data: CalcPdfData = {
        calculatorTitle: "Greenfield Runoff Rate Calculator",
        calculatorSubtitle: "IH124 Method — Institute of Hydrology Report 124 (FSR/FEH Methodology)",
        projectName: project.name || undefined,
        siteAddress: project.siteAddress || undefined,
        postcode: project.postcode || undefined,
        projectRef: project.projectRef || undefined,
        notes: project.notes || undefined,
        logoDataUrl: logo,
        inputs: [
          { label: "Catchment Area", value: inputs.area, unit: "ha" },
          { label: "Standard Average Annual Rainfall (SAAR)", value: inputs.saar, unit: "mm" },
          { label: "Climate Change Allowance", value: inputs.cc, unit: "%" },
          { label: "Method", value: "IH124 (QBAR = 0.00108 × A\u00b2\u02d9\u2078\u2079 × SAAR\u00b9\u02d9\u00b9\u2077)", unit: "" },
        ],
        formula: "QBAR (m³/s) = 0.00108 × A_km²^0.89 × SAAR^1.17 — IH124, FSR/FEH growth factors applied",
        resultSections: [
          {
            title: "QBAR — Mean Annual Flood",
            rows: [
              { label: "QBAR (Mean Annual Flood)", value: fmt(result.qbarLs, 2), unit: "l/s" },
              { label: "QBAR per unit area", value: fmt(result.qbarLs / num(inputs.area), 2), unit: "l/s/ha" },
            ],
          },
          {
            title: "Peak Runoff Rate by Return Period",
            rows: [
              ...result.flows.map(f => ({
                label: f.label,
                value: `${fmt(f.qls, 2)} l/s  (${fmt(f.qSpecific, 2)} l/s/ha)`,
                unit: "",
                highlight: f.T === 1 || f.T === 100,
              })),
              {
                label: `1 in 100 Year + ${inputs.cc}% Climate Change`,
                value: `${fmt(result.qCC, 2)} l/s  (${fmt(result.qCCSpecific, 2)} l/s/ha)`,
                unit: "",
                highlight: true,
              },
            ],
          },
        ],
        disclaimer:
          "Calculated in accordance with IH124 (Institute of Hydrology Report 124) methodology using standard English growth factors. " +
          "QBAR derived from formula: 0.00108 × A(km²)^0.89 × SAAR^1.17. Growth factors from FSR/FEH. " +
          "SAAR should be obtained from the FEH Web Service or Environment Agency data for the specific site. " +
          "Results to be verified by a chartered civil/drainage engineer prior to design or planning submission. " +
          "© Onn Point Civil Engineering Design Consultancy.",
      };
      const doc = generateCalcPdf(data);
      const ref = project.projectRef || project.name || "Greenfield";
      doc.save(`${ref.replace(/\s+/g, "_")}_Greenfield_Runoff.pdf`);
      toast.success("PDF downloaded");
      if (project.name) onSave({ area: inputs.area, saar: inputs.saar, cc: inputs.cc }, result as unknown as Record<string, unknown>);
    } catch (e: any) {
      toast.error("PDF generation failed: " + e.message);
    } finally { setPdfLoading(false); }
  }

  return (
    <div className="space-y-6">
      <InfoBanner text="Uses the IH124 method (Institute of Hydrology Report 124) — the standard UK approach for determining greenfield runoff rates as SuDS targets for new developments. SAAR (Standard Average Annual Rainfall) is available from the FEH Web Service or EA National River Flow Archive." />

      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2"><Calculator className="h-4 w-4 text-red-700" /> Inputs</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Catchment Area" unit="ha" tooltip="Total drainage catchment area in hectares (1 ha = 10,000 m²)">
            <Input placeholder="e.g. 2.5" value={inputs.area} onChange={set("area")} />
          </Field>
          <Field label="SAAR" unit="mm" tooltip="Standard Average Annual Rainfall — look up for your site from FEH Web Service. Typical UK values: Scotland 1,200–2,000mm, North England 900–1,200mm, Midlands/South 600–900mm">
            <Input placeholder="e.g. 800" value={inputs.saar} onChange={set("saar")} />
          </Field>
          <Field label="Climate Change Allowance" unit="%" tooltip="Additional allowance on Q100 for climate change. CIRIA C753 recommends +40% for most of England.">
            <Input placeholder="40" value={inputs.cc} onChange={set("cc")} />
          </Field>
        </div>
        <div className="mt-4">
          <Button onClick={calculate} className="bg-red-700 hover:bg-red-800 text-white gap-2">
            <Calculator className="h-4 w-4" /> Calculate
          </Button>
        </div>
      </div>

      {result && (
        <>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-slate-800 px-5 py-3 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-green-400" />
              <h3 className="text-sm font-semibold text-white">Results</h3>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <ResultCard label="QBAR (Mean Annual Flood)" value={fmt(result.qbarLs, 2)} unit="l/s" sub={`${fmt(result.qbarLs / num(inputs.area), 2)} l/s/ha`} />
                <ResultCard label={`Q100 + ${inputs.cc}% Climate Change`} value={fmt(result.qCC, 2)} unit="l/s" sub={`${fmt(result.qCCSpecific, 2)} l/s/ha`} highlight />
              </div>
              <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
                <thead>
                  <tr className="bg-slate-800 text-white">
                    <th className="text-left px-4 py-2 text-xs font-semibold">Return Period</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold">Growth Factor</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold">Peak Flow (l/s)</th>
                    <th className="text-right px-4 py-2 text-xs font-semibold">Specific (l/s/ha)</th>
                  </tr>
                </thead>
                <tbody>
                  {result.flows.map((f, i) => (
                    <tr key={f.T} className={cn("border-t border-slate-100", (f.T === 1 || f.T === 100) && "bg-red-50", i % 2 === 0 && !(f.T === 1 || f.T === 100) && "bg-slate-50/50")}>
                      <td className="px-4 py-2 text-slate-700 font-medium">{f.label}</td>
                      <td className="px-4 py-2 text-right text-slate-500">{f.gf.toFixed(3)}</td>
                      <td className={cn("px-4 py-2 text-right font-mono font-semibold", (f.T === 1 || f.T === 100) ? "text-red-700" : "text-slate-800")}>{fmt(f.qls, 2)}</td>
                      <td className={cn("px-4 py-2 text-right font-mono", (f.T === 1 || f.T === 100) ? "text-red-700" : "text-slate-600")}>{fmt(f.qSpecific, 2)}</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-red-300 bg-red-50 font-semibold">
                    <td className="px-4 py-2 text-red-800">1 in 100 Year + {inputs.cc}% CC</td>
                    <td className="px-4 py-2" />
                    <td className="px-4 py-2 text-right font-mono text-red-700">{fmt(result.qCC, 2)}</td>
                    <td className="px-4 py-2 text-right font-mono text-red-700">{fmt(result.qCCSpecific, 2)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="text-xs text-slate-400">Based on IH124 growth factors (median for England). SAAR used: {inputs.saar}mm. Area: {inputs.area}ha.</p>
            </div>
          </div>
          <div className="flex gap-3">
            <Button onClick={handlePdf} disabled={pdfLoading} variant="outline" className="border-red-700 text-red-700 hover:bg-red-50 gap-2">
              {pdfLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Generate PDF Report
            </Button>
            {project.name && (
              <Button onClick={() => onSave({ area: inputs.area, saar: inputs.saar, cc: inputs.cc }, result as unknown as Record<string, unknown>)} variant="outline" className="gap-2">
                <Save className="h-4 w-4" /> Save Calculation
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Brownfield MRM Calculator ────────────────────────────────────────────────

const CV_PRESETS = [
  { label: "Impermeable (roofs, tarmac) — 0.90", value: "0.90" },
  { label: "Concrete / block paving — 0.75" , value: "0.75" },
  { label: "Gravel — 0.45", value: "0.45" },
  { label: "Grass / parkland — 0.25", value: "0.25" },
  { label: "Woodland / pasture — 0.10", value: "0.10" },
  { label: "Custom", value: "custom" },
];

function BrownfieldCalc({ project, onSave }: { project: ProjectState; onSave: (i: Record<string, unknown>, r: Record<string, unknown>) => void }) {
  const [inputs, setInputs] = useState({ area: "", cvPreset: "0.90", cvCustom: "", intensity: "" });
  const [result, setResult] = useState<{ qm3s: number; qls: number; qSpecific: number } | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const setI = (k: keyof typeof inputs) => (e: React.ChangeEvent<HTMLInputElement>) => setInputs(v => ({ ...v, [k]: e.target.value }));

  function calculate() {
    const area = num(inputs.area);
    const cv = inputs.cvPreset === "custom" ? num(inputs.cvCustom) : num(inputs.cvPreset);
    const i = num(inputs.intensity);
    if (!area || !cv || !i) { toast.error("Enter all fields"); return; }
    const qm3s = cv * i * area / 360;
    const qls = qm3s * 1000;
    setResult({ qm3s, qls, qSpecific: qls / area });
    toast.success("Calculation complete");
  }

  async function handlePdf() {
    if (!result) return;
    setPdfLoading(true);
    try {
      const logo = await loadLogoAsDataUrl();
      const cvVal = inputs.cvPreset === "custom" ? inputs.cvCustom : inputs.cvPreset;
      const data: CalcPdfData = {
        calculatorTitle: "Brownfield Runoff Rate Calculator — Modified Rational Method",
        calculatorSubtitle: "Q = Cv × i × A / 360  (Q in m³/s, i in mm/hr, A in ha)",
        projectName: project.name || undefined, siteAddress: project.siteAddress || undefined,
        postcode: project.postcode || undefined, projectRef: project.projectRef || undefined,
        logoDataUrl: logo,
        inputs: [
          { label: "Catchment Area", value: inputs.area, unit: "ha" },
          { label: "Volumetric Runoff Coefficient (Cv)", value: cvVal, unit: "—" },
          { label: "Rainfall Intensity (from FEH)", value: inputs.intensity, unit: "mm/hr" },
        ],
        formula: "Q (m³/s) = Cv × i (mm/hr) × A (ha) / 360 — Modified Rational Method",
        resultSections: [{
          title: "Peak Runoff",
          rows: [
            { label: "Peak Flow (m³/s)", value: fmt(result.qm3s, 4), unit: "m³/s" },
            { label: "Peak Flow (l/s)", value: fmt(result.qls, 2), unit: "l/s", highlight: true },
            { label: "Specific Runoff", value: fmt(result.qSpecific, 2), unit: "l/s/ha" },
          ],
        }],
      };
      generateCalcPdf(data).save("Brownfield_MRM_Runoff.pdf");
      toast.success("PDF downloaded");
    } catch (e: any) { toast.error("PDF failed: " + e.message); }
    finally { setPdfLoading(false); }
  }

  return (
    <div className="space-y-6">
      <InfoBanner text="The Modified Rational Method calculates peak runoff using a volumetric runoff coefficient and design rainfall intensity. Rainfall intensity should be obtained from the FEH Web Service (FEH-ReFH or FEH13 rainfall statistics) for the required return period and storm duration (typically equal to tc)." />
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2"><Calculator className="h-4 w-4 text-red-700" /> Inputs</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Catchment Area" unit="ha"><Input placeholder="e.g. 1.5" value={inputs.area} onChange={setI("area")} /></Field>
          <Field label="Rainfall Intensity (FEH)" unit="mm/hr" tooltip="Obtain from FEH Web Service for your return period and storm duration tc. Typical 1-in-100 yr values: 30–80 mm/hr depending on site.">
            <Input placeholder="e.g. 45" value={inputs.intensity} onChange={setI("intensity")} />
          </Field>
          <div className="grid gap-1.5 sm:col-span-2">
            <Label className="text-xs text-slate-600 font-medium">Runoff Coefficient (Cv)</Label>
            <Select value={inputs.cvPreset} onValueChange={v => setInputs(i => ({ ...i, cvPreset: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{CV_PRESETS.map(p => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
            </Select>
            {inputs.cvPreset === "custom" && (
              <Input placeholder="Enter Cv (0.0–1.0)" value={inputs.cvCustom} onChange={setI("cvCustom")} className="mt-1" />
            )}
          </div>
        </div>
        <Button onClick={calculate} className="mt-4 bg-red-700 hover:bg-red-800 text-white gap-2"><Calculator className="h-4 w-4" /> Calculate</Button>
      </div>
      {result && (
        <>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-slate-800 px-5 py-3 flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-400" /><h3 className="text-sm font-semibold text-white">Results</h3></div>
            <div className="p-5 grid grid-cols-3 gap-3">
              <ResultCard label="Peak Flow" value={fmt(result.qm3s, 4)} unit="m³/s" />
              <ResultCard label="Peak Flow" value={fmt(result.qls, 2)} unit="l/s" highlight />
              <ResultCard label="Specific Runoff" value={fmt(result.qSpecific, 2)} unit="l/s/ha" />
            </div>
          </div>
          <Button onClick={handlePdf} disabled={pdfLoading} variant="outline" className="border-red-700 text-red-700 hover:bg-red-50 gap-2">
            {pdfLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Generate PDF Report
          </Button>
        </>
      )}
    </div>
  );
}

// ─── Infiltration Rate Calculator ─────────────────────────────────────────────

function InfiltrationCalc({ project: _p }: { project: ProjectState; onSave: (i: Record<string, unknown>, r: Record<string, unknown>) => void }) {
  const [inputs, setInputs] = useState({ dropMm: "150", timeSec: "", trials: ["", "", ""] });
  const [result, setResult] = useState<{ vp: number; k: number; suitable: boolean } | null>(null);
  const setI = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setInputs(v => ({ ...v, [k]: e.target.value }));
  const setTrial = (i: number) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setInputs(v => { const t = [...v.trials]; t[i] = e.target.value; return { ...v, trials: t }; });

  function calculate() {
    const trials = inputs.trials.map(num).filter(v => v > 0);
    const avgTime = trials.reduce((a, b) => a + b, 0) / (trials.length || 1);
    const drop = num(inputs.dropMm) || 150;
    const vp = avgTime / drop;
    const k = 1 / (15 * vp);
    setResult({ vp, k, suitable: vp <= 50 });
    toast.success("Calculation complete");
  }

  return (
    <div className="space-y-6">
      <InfoBanner text="Converts standard UK percolation test results (BS EN ISO 21268 / BRE Digest 365) to hydraulic conductivity K (m/s). Conduct at least 3 trials. Only the average of trials 3+ should be used after the soil is saturated." />
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2"><Calculator className="h-4 w-4 text-red-700" /> Percolation Test Data</h3>
        <div className="grid gap-4">
          <Field label="Water Drop Distance" unit="mm" tooltip="Typically 150mm (from 75% to 25% of 300mm pit depth — standard UK percolation test)">
            <Input value={inputs.dropMm} onChange={setI("dropMm")} />
          </Field>
          <div className="grid gap-1.5">
            <Label className="text-xs text-slate-600 font-medium">Trial Times (seconds for water to fall {inputs.dropMm}mm)</Label>
            <div className="grid grid-cols-3 gap-3">
              {inputs.trials.map((t, i) => (
                <div key={i}>
                  <Label className="text-[10px] text-slate-400">Trial {i + 1}{i === 0 ? " (saturating)" : ""}</Label>
                  <Input placeholder="seconds" value={t} onChange={setTrial(i)} />
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-400">Trial 1 is a saturation run — use Trials 2 & 3 for the average (or enter all three and average will be computed).</p>
          </div>
        </div>
        <Button onClick={calculate} className="mt-4 bg-red-700 hover:bg-red-800 text-white gap-2"><Calculator className="h-4 w-4" /> Calculate</Button>
      </div>
      {result && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className={cn("px-5 py-3 flex items-center gap-2", result.suitable ? "bg-green-700" : "bg-red-700")}>
            {result.suitable ? <CheckCircle2 className="h-4 w-4 text-white" /> : <AlertCircle className="h-4 w-4 text-white" />}
            <h3 className="text-sm font-semibold text-white">
              {result.suitable ? "Soil suitable for infiltration (Vp ≤ 50 s/mm)" : "Soil unsuitable for infiltration (Vp > 50 s/mm)"}
            </h3>
          </div>
          <div className="p-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
            <ResultCard label="Vp (Percolation Value)" value={fmt(result.vp, 1)} unit="s/mm" />
            <ResultCard label="Hydraulic Conductivity K" value={result.k.toExponential(2)} unit="m/s" highlight={result.suitable} />
            <ResultCard label="BRE Digest 365 Limit" value="50" unit="s/mm max" />
          </div>
          <p className="px-5 pb-4 text-xs text-slate-400">K derived from: K = 1 / (15 × Vp) — BRE Digest 365. For soakaway design, use K in the BRE 365 soakaway sizing spreadsheet.</p>
        </div>
      )}
    </div>
  );
}

// ─── Foul Drain Size (Part H) ─────────────────────────────────────────────────

function FoulDrainCalc({ project: _p }: { project: ProjectState; onSave: (i: Record<string, unknown>, r: Record<string, unknown>) => void }) {
  const [inputs, setInputs] = useState({ persons: "4", dwellings: "1", gradient: "1:80", diameter: "100" });
  const [result, setResult] = useState<{ dwf: number; vel: number; capacity: number; ok: boolean } | null>(null);
  const setI = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setInputs(v => ({ ...v, [k]: e.target.value }));

  function calculate() {
    const n = num(inputs.persons) * num(inputs.dwellings);
    const D = num(inputs.diameter) / 1000;
    const gradStr = inputs.gradient.replace("1:", "");
    const S = 1 / num(gradStr);
    const n_mann = 0.011;
    const A = Math.PI * D * D / 4;
    const R = D / 4;
    const capacity = (1 / n_mann) * A * Math.pow(R, 2 / 3) * Math.pow(S, 0.5) * 1000;
    const dwf = n * 150 * 14 / 86400;
    const vel = (1 / n_mann) * Math.pow(R, 2 / 3) * Math.pow(S, 0.5);
    setResult({ dwf: dwf * 1000, vel, capacity, ok: capacity > dwf * 1000 && vel >= 0.7 });
    toast.success("Calculation complete");
  }

  return (
    <div className="space-y-6">
      <InfoBanner text="Pipe sizing for foul drainage per Building Regulations Approved Document H. Uses Manning's equation (n=0.011 for smooth pipe). Minimum self-cleansing velocity: 0.7 m/s. DWF based on 150 l/person/day with a peak factor of 14× for design flow." />
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2"><Calculator className="h-4 w-4 text-red-700" /> Inputs</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Field label="Persons per Dwelling"><Input placeholder="4" value={inputs.persons} onChange={setI("persons")} /></Field>
          <Field label="Number of Dwellings"><Input placeholder="1" value={inputs.dwellings} onChange={setI("dwellings")} /></Field>
          <Field label="Pipe Gradient">
            <Select value={inputs.gradient} onValueChange={v => setInputs(i => ({ ...i, gradient: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {["1:40","1:60","1:80","1:100","1:150","1:200"].map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Pipe Diameter" unit="mm">
            <Select value={inputs.diameter} onValueChange={v => setInputs(i => ({ ...i, diameter: v }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {["100","150","225","300"].map(d => <SelectItem key={d} value={d}>{d}mm</SelectItem>)}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Button onClick={calculate} className="mt-4 bg-red-700 hover:bg-red-800 text-white gap-2"><Calculator className="h-4 w-4" /> Calculate</Button>
      </div>
      {result && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className={cn("px-5 py-3 flex items-center gap-2", result.ok ? "bg-green-700" : "bg-red-700")}>
            {result.ok ? <CheckCircle2 className="h-4 w-4 text-white" /> : <AlertCircle className="h-4 w-4 text-white" />}
            <h3 className="text-sm font-semibold text-white">{result.ok ? "Pipe size adequate" : "Increase pipe size or gradient"}</h3>
          </div>
          <div className="p-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
            <ResultCard label="Design Flow (DWF × 14)" value={fmt(result.dwf, 2)} unit="l/s" />
            <ResultCard label="Pipe Capacity (full bore)" value={fmt(result.capacity, 2)} unit="l/s" highlight={result.capacity > result.dwf} />
            <ResultCard label="Flow Velocity" value={fmt(result.vel, 2)} unit="m/s" highlight={result.vel >= 0.7} />
          </div>
          <p className="px-5 pb-4 text-xs text-slate-400">Manning n=0.011 (smooth pipe). Minimum velocity 0.7 m/s required for self-cleansing. DWF = {num(inputs.persons) * num(inputs.dwellings)} persons × 150 l/day × 14 peak factor / 86,400.</p>
        </div>
      )}
    </div>
  );
}

// ─── Cesspool Size Calculator ─────────────────────────────────────────────────

function CesspoolCalc({ project, onSave }: { project: ProjectState; onSave: (i: Record<string, unknown>, r: Record<string, unknown>) => void }) {
  const [persons, setPersons] = useState("4");
  const [emptyDays, setEmptyDays] = useState("45");
  const [result, setResult] = useState<{ partHMin: number; designCapacity: number; emptyFreq: number } | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  function calculate() {
    const n = Math.max(1, num(persons));
    const d = Math.max(7, num(emptyDays));
    const partHMin = n <= 2 ? 18000 : 18000 + (n - 2) * 6800;
    const byDwf = d * 150 * n;
    const designCapacity = Math.max(partHMin, byDwf);
    const emptyFreq = designCapacity / (n * 150);
    setResult({ partHMin, designCapacity, emptyFreq });
    toast.success("Calculation complete");
    if (project.name) onSave({ persons, emptyDays }, { partHMin, designCapacity, emptyFreq });
  }

  async function handlePdf() {
    if (!result) return;
    setPdfLoading(true);
    try {
      const logo = await loadLogoAsDataUrl();
      const data: CalcPdfData = {
        calculatorTitle: "Cesspool Size Calculator",
        calculatorSubtitle: "Building Regulations Approved Document H — Table 4 (H2 Cesspools)",
        projectName: project.name || undefined, siteAddress: project.siteAddress || undefined,
        postcode: project.postcode || undefined, projectRef: project.projectRef || undefined,
        logoDataUrl: logo,
        inputs: [
          { label: "Number of Persons", value: persons, unit: "persons" },
          { label: "Emptying Frequency", value: emptyDays, unit: "days" },
          { label: "Daily Wastewater Flow", value: "150", unit: "l/person/day (Part H)" },
        ],
        formula: "Min capacity = 18,000L + (N–2) × 6,800L for N>2 persons (Part H Table 4). Design = max(Part H min, DWF × days).",
        resultSections: [{
          title: "Cesspool Capacity",
          rows: [
            { label: "Part H Minimum Capacity", value: `${(result.partHMin / 1000).toFixed(1)} m³  (${result.partHMin.toLocaleString()} litres)`, unit: "" },
            { label: "Design Capacity (DWF × emptying days)", value: `${(result.designCapacity / 1000).toFixed(1)} m³  (${result.designCapacity.toLocaleString()} litres)`, unit: "", highlight: true },
            { label: "Emptying Frequency at Design Capacity", value: `${result.emptyFreq.toFixed(0)}`, unit: "days" },
          ],
        }],
        disclaimer: "Calculated in accordance with Building Regulations Approved Document H (H2), Table 4. Daily wastewater: 150 l/person/day. Cesspool to be constructed watertight with no overflow. Access for emptying vehicle within 30m. © Onn Point Civil Engineering Design Consultancy.",
      };
      generateCalcPdf(data).save(`${(project.projectRef || project.name || "Cesspool").replace(/\s+/g, "_")}_Cesspool_Calc.pdf`);
      toast.success("PDF downloaded");
    } catch (e: any) { toast.error("PDF failed: " + e.message); }
    finally { setPdfLoading(false); }
  }

  return (
    <div className="space-y-6">
      <InfoBanner text="Calculates minimum cesspool capacity per Building Regulations Approved Document H, Table 4 (H2). Cesspool must be watertight with no overflow. Minimum 18,000 litres for up to 2 persons. Access for emptying vehicle required within 30m of cesspool." />
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4 flex items-center gap-2"><Calculator className="h-4 w-4 text-red-700" /> Inputs</h3>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Number of Persons" tooltip="Total occupancy of the dwelling(s) served by the cesspool">
            <Input placeholder="4" value={persons} onChange={e => setPersons(e.target.value)} />
          </Field>
          <Field label="Emptying Frequency" unit="days" tooltip="Minimum 45 days per Part H. May need to be shorter if access is restricted.">
            <Input placeholder="45" value={emptyDays} onChange={e => setEmptyDays(e.target.value)} />
          </Field>
        </div>
        <Button onClick={calculate} className="mt-4 bg-red-700 hover:bg-red-800 text-white gap-2"><Calculator className="h-4 w-4" /> Calculate</Button>
      </div>
      {result && (
        <>
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-slate-800 px-5 py-3 flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-green-400" /><h3 className="text-sm font-semibold text-white">Results</h3></div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <ResultCard label="Part H Minimum" value={`${(result.partHMin / 1000).toFixed(1)} m³`} unit={`${result.partHMin.toLocaleString()} litres`} />
              <ResultCard label="Design Capacity" value={`${(result.designCapacity / 1000).toFixed(1)} m³`} unit={`${result.designCapacity.toLocaleString()} litres`} highlight />
              <ResultCard label="Emptying Frequency" value={`${result.emptyFreq.toFixed(0)} days`} unit="at design capacity" />
            </div>
          </div>
          <div className="flex gap-3">
            <Button onClick={handlePdf} disabled={pdfLoading} variant="outline" className="border-red-700 text-red-700 hover:bg-red-50 gap-2">
              {pdfLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Generate PDF Report
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

// ─── Shared UI primitives ─────────────────────────────────────────────────────

function InfoBanner({ text }: { text: string }) {
  return (
    <div className="flex gap-2.5 p-3.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-700 leading-relaxed">
      <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-blue-500" />
      <span>{text}</span>
    </div>
  );
}

function Field({ label, unit, tooltip, children }: { label: string; unit?: string; tooltip?: string; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-1">
        <Label className="text-xs text-slate-600 font-medium">{label}{unit ? ` (${unit})` : ""}</Label>
        {tooltip && (
          <div className="relative">
            <button type="button" className="text-slate-300 hover:text-slate-500" onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
              <Info className="h-3 w-3" />
            </button>
            {show && (
              <div className="absolute z-50 left-4 top-0 w-64 bg-slate-800 text-white text-xs p-2.5 rounded-lg shadow-lg leading-relaxed">
                {tooltip}
              </div>
            )}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

function ResultCard({ label, value, unit, highlight = false }: { label: string; value: string; unit?: string; highlight?: boolean }) {
  return (
    <div className={cn("rounded-lg p-3.5 border", highlight ? "bg-red-50 border-red-200" : "bg-slate-50 border-slate-200")}>
      <p className="text-xs text-slate-500 mb-1">{label}</p>
      <p className={cn("text-lg font-bold font-mono", highlight ? "text-red-700" : "text-slate-800")}>{value}</p>
      {unit && <p className="text-xs text-slate-400 mt-0.5">{unit}</p>}
    </div>
  );
}

// ─── Project state & save/load ────────────────────────────────────────────────

interface ProjectState { id?: number; name: string; siteAddress: string; postcode: string; projectRef: string; notes: string; }
const emptyProject = (): ProjectState => ({ name: "", siteAddress: "", postcode: "", projectRef: "", notes: "" });

function ProjectBar({
  project, setProject, activeCalc, onInputsSave,
}: {
  project: ProjectState;
  setProject: (p: ProjectState) => void;
  activeCalc: CalcType;
  onInputsSave: (p: ProjectState) => void;
}) {
  const [open, setOpen] = useState(false);
  const [loadOpen, setLoadOpen] = useState(false);
  const [saved, setSaved] = useState<SavedProject[]>([]);
  const [saving, setSaving] = useState(false);
  const set = (k: keyof ProjectState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setProject({ ...project, [k]: e.target.value });

  async function fetchSaved() {
    try {
      const r = await fetch(`${API}/api/calc-projects`, { credentials: "include" });
      setSaved(await r.json());
    } catch { toast.error("Failed to load projects"); }
  }

  async function handleSave() {
    if (!project.name.trim()) { toast.error("Enter a project name first"); setOpen(true); return; }
    setSaving(true);
    try {
      const body = { name: project.name, siteAddress: project.siteAddress, postcode: project.postcode, projectRef: project.projectRef, notes: project.notes, calculatorType: activeCalc };
      const url = project.id ? `${API}/api/calc-projects/${project.id}` : `${API}/api/calc-projects`;
      const method = project.id ? "PATCH" : "POST";
      const r = await fetch(url, { method, credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await r.json();
      setProject({ ...project, id: data.id });
      toast.success(project.id ? "Project updated" : "Project saved");
      onInputsSave(project);
    } catch { toast.error("Save failed"); }
    finally { setSaving(false); }
  }

  async function handleLoad(p: SavedProject) {
    setProject({ id: p.id, name: p.name, siteAddress: p.site_address ?? "", postcode: p.postcode ?? "", projectRef: p.project_ref ?? "", notes: p.notes ?? "" });
    setLoadOpen(false);
    toast.success(`Loaded: ${p.name}`);
  }

  async function handleDelete(id: number) {
    await fetch(`${API}/api/calc-projects/${id}`, { method: "DELETE", credentials: "include" });
    setSaved(s => s.filter(p => p.id !== id));
    toast.success("Project deleted");
  }

  return (
    <>
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm">
        <button
          onClick={() => setOpen(o => !o)}
          className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-xl transition-colors"
        >
          <span className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-red-700" />
            {project.name ? <><span className="text-red-700">{project.name}</span>{project.siteAddress && <span className="text-slate-400 text-xs ml-1">— {project.siteAddress}</span>}</> : "Project Details (optional)"}
          </span>
          <span className="flex items-center gap-2">
            {project.id && <span className="text-xs text-green-600 bg-green-50 px-2 py-0.5 rounded-full border border-green-200">Saved</span>}
            {open ? <ChevronUp className="h-4 w-4 text-slate-400" /> : <ChevronDown className="h-4 w-4 text-slate-400" />}
          </span>
        </button>
        {open && (
          <div className="px-4 pb-4 space-y-3 border-t border-slate-100 pt-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="grid gap-1">
                <Label className="text-xs text-slate-500">Project Name</Label>
                <Input placeholder="e.g. Smith Rd Drainage" value={project.name} onChange={set("name")} className="h-8 text-xs" />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs text-slate-500">Site Address</Label>
                <Input placeholder="14 High Street…" value={project.siteAddress} onChange={set("siteAddress")} className="h-8 text-xs" />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs text-slate-500">Postcode</Label>
                <Input placeholder="B1 1BB" value={project.postcode} onChange={set("postcode")} className="h-8 text-xs" />
              </div>
              <div className="grid gap-1">
                <Label className="text-xs text-slate-500">Project Ref</Label>
                <Input placeholder="OP-2026-001" value={project.projectRef} onChange={set("projectRef")} className="h-8 text-xs" />
              </div>
            </div>
            <div className="grid gap-1">
              <Label className="text-xs text-slate-500">Notes</Label>
              <Textarea placeholder="Any notes to include in the report…" value={project.notes} onChange={set("notes")} rows={2} className="text-xs" />
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={handleSave} disabled={saving} className="bg-red-700 hover:bg-red-800 h-7 text-xs gap-1.5">
                {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />} {project.id ? "Update" : "Save Project"}
              </Button>
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1.5" onClick={() => { fetchSaved(); setLoadOpen(true); }}>
                <FolderOpen className="h-3 w-3" /> Load Project
              </Button>
              {project.id && (
                <Button size="sm" variant="ghost" className="h-7 text-xs text-slate-400 hover:text-slate-600 gap-1.5" onClick={() => setProject(emptyProject())}>
                  New
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      <Dialog open={loadOpen} onOpenChange={setLoadOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Saved Projects</DialogTitle></DialogHeader>
          {saved.length === 0 ? (
            <p className="text-sm text-slate-400 py-4 text-center">No saved projects yet.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {saved.map(p => (
                <div key={p.id} className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{p.name}</p>
                    <p className="text-xs text-slate-400 truncate">{[p.site_address, p.postcode].filter(Boolean).join(", ")}</p>
                    <p className="text-[10px] text-slate-300 mt-0.5">{CALC_DEFS.find(c => c.id === p.calculator_type)?.shortLabel} · {new Date(p.updated_at).toLocaleDateString("en-GB")}</p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button size="sm" className="h-7 text-xs bg-red-700 hover:bg-red-800" onClick={() => handleLoad(p)}>Load</Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-slate-300 hover:text-red-500" onClick={() => handleDelete(p.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function CalculationsPage() {
  const [activeCalc, setActiveCalc] = useState<CalcType>("greenfield");
  const [project, setProject] = useState<ProjectState>(emptyProject());

  const handleSave = useCallback(async (inputs: Record<string, unknown>, results: Record<string, unknown>) => {
    if (!project.id || !project.name) return;
    try {
      await fetch(`${API}/api/calc-projects/${project.id}`, {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calculatorType: activeCalc, inputsJson: inputs, resultsJson: results }),
      });
    } catch {}
  }, [project.id, project.name, activeCalc]);

  const activeCalcDef = CALC_DEFS.find(c => c.id === activeCalc)!;

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Header */}
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Drainage Calculators</h1>
          <p className="text-sm text-slate-500 mt-0.5">Professional UK drainage calculations with PDF report generation</p>
        </div>

        {/* Project bar */}
        <ProjectBar project={project} setProject={setProject} activeCalc={activeCalc} onInputsSave={() => {}} />

        {/* Calculator tabs */}
        <Tabs value={activeCalc} onValueChange={v => setActiveCalc(v as CalcType)}>
          <TabsList className="grid grid-cols-5 w-full h-auto gap-1 bg-slate-100 p-1 rounded-xl">
            {CALC_DEFS.map(c => (
              <TabsTrigger
                key={c.id}
                value={c.id}
                className="rounded-lg px-2 py-2 text-xs font-medium data-[state=active]:bg-white data-[state=active]:text-red-700 data-[state=active]:shadow-sm whitespace-nowrap"
              >
                {c.shortLabel}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* Tab description */}
          <div className="flex items-center gap-2 px-1 mt-1">
            <Calculator className="h-3.5 w-3.5 text-red-700 shrink-0" />
            <p className="text-xs text-slate-500">{activeCalcDef.description}</p>
          </div>

          <TabsContent value="greenfield" className="mt-4">
            <GreenfieldCalc project={project} onSave={handleSave} />
          </TabsContent>
          <TabsContent value="brownfield" className="mt-4">
            <BrownfieldCalc project={project} onSave={handleSave} />
          </TabsContent>
          <TabsContent value="infiltration" className="mt-4">
            <InfiltrationCalc project={project} onSave={handleSave} />
          </TabsContent>
          <TabsContent value="foul-drain" className="mt-4">
            <FoulDrainCalc project={project} onSave={handleSave} />
          </TabsContent>
          <TabsContent value="cesspool" className="mt-4">
            <CesspoolCalc project={project} onSave={handleSave} />
          </TabsContent>
        </Tabs>
      </div>
    </AppShell>
  );
}
