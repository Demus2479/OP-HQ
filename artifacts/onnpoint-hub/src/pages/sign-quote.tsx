import { useEffect, useRef, useState } from "react";
import { useRoute } from "wouter";
import SignatureCanvas from "react-signature-canvas";
import { generateQuotePdf, fetchLogoDataUrl } from "@/lib/generateQuotePdf";

const API = import.meta.env.VITE_API_URL ?? "";

interface QuoteData {
  quote: {
    id: number;
    token: string;
    status: string;
    quoteRef?: string;
    clientName?: string;
    clientEmail?: string;
    expiresAt?: string;
    signedAt?: string;
    signedByName?: string;
  };
  item: {
    id: number;
    title: string;
    description?: string;
    siteAddress?: string;
    planningRef?: string;
    dueDate?: string;
    valueGbp?: number | null;
    notes?: string;
    customFields?: Record<string, unknown>;
  };
  client?: { name?: string; email?: string; address?: string; phone?: string; company?: string };
  settings?: {
    companyName?: string;
    tagline?: string;
    address?: string;
    phone?: string;
    email?: string;
    website?: string;
    vatNumber?: string;
    logoUrl?: string;
    defaultPaymentTerms?: string;
    defaultVatRate?: number;
    legalEntityName?: string;
  };
  services: { name: string; qty: number; unitPrice: number; lineTotal: number }[];
}

export default function SignQuotePage() {
  const [, params] = useRoute("/sign/:token");
  const token = params?.token;

  const [data, setData] = useState<QuoteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [signerName, setSignerName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [cleared, setCleared] = useState(false);
  const sigRef = useRef<SignatureCanvas>(null);
  const [includedIndices, setIncludedIndices] = useState<Set<number>>(new Set());

  // Invoicing details — pre-filled from client data once loaded
  const [invoiceName, setInvoiceName] = useState("");
  const [invoiceCompany, setInvoiceCompany] = useState("");
  const [invoiceAddress, setInvoiceAddress] = useState("");
  const [invoiceEmail, setInvoiceEmail] = useState("");
  const [invoicePhone, setInvoicePhone] = useState("");

  useEffect(() => {
    if (!token) return;
    fetch(`${API}/api/quotes/${token}`)
      .then(async r => {
        if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || "Not found"); }
        return r.json();
      })
      .then((d: QuoteData) => {
        setData(d);
        setIncludedIndices(new Set(d.services.map((_, i) => i)));
        setInvoiceName(d.client?.name ?? d.quote.clientName ?? "");
        setInvoiceCompany(d.client?.name ?? "");
        setInvoiceAddress(d.client?.address ?? "");
        setInvoiceEmail(d.quote.clientEmail ?? d.client?.email ?? "");
        setInvoicePhone(d.client?.phone ?? "");
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  const toggleService = (i: number) => {
    setIncludedIndices(prev => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i); else next.add(i);
      return next;
    });
  };

  const selectedServices = data?.services.filter((_, i) => includedIndices.has(i)) ?? [];
  const total = selectedServices.length > 0
    ? selectedServices.reduce((s, r) => s + r.lineTotal, 0)
    : Number(data?.item.valueGbp ?? 0);
  const vatRate = Number(data?.settings?.defaultVatRate ?? 20);

  async function handleSign() {
    if (!sigRef.current || sigRef.current.isEmpty()) {
      alert("Please draw your signature in the box.");
      return;
    }
    if (!signerName.trim()) {
      alert("Please enter your full name.");
      return;
    }
    if (includedIndices.size === 0) {
      alert("Please include at least one service.");
      return;
    }
    setSubmitting(true);
    try {
      const signatureData = sigRef.current.toDataURL("image/png");
      const resp = await fetch(`${API}/api/quotes/${token}/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          signedByName: signerName.trim(),
          signatureData,
          acceptedServiceIndices: [...includedIndices],
          invoicingDetails: {
            name: invoiceName.trim() || undefined,
            company: invoiceCompany.trim() || undefined,
            address: invoiceAddress.trim() || undefined,
            email: invoiceEmail.trim() || undefined,
            phone: invoicePhone.trim() || undefined,
          },
        }),
      });
      if (!resp.ok) { const j = await resp.json().catch(() => ({})); throw new Error(j.error || "Failed to sign"); }
      setSuccess(true);

      if (data) {
        const logoDataUrl = data.settings?.logoUrl
          ? await fetchLogoDataUrl(data.settings.logoUrl, API)
          : undefined;
        const pdf = generateQuotePdf({
          quoteRef: data.quote.quoteRef,
          projectTitle: data.item.title,
          clientName: invoiceName || data.quote.clientName,
          clientCompany: invoiceCompany.trim() || (data.item.customFields?.contactCompany as string) || data.client?.company || undefined,
          clientEmail: invoiceEmail || data.quote.clientEmail,
          clientAddress: invoiceAddress || data.client?.address,
          siteAddress: data.item.siteAddress ?? undefined,
          planningRef: data.item.planningRef ?? undefined,
          dueDate: data.item.dueDate ?? undefined,
          overview: (data.item.customFields?.overview as string) || undefined,
          description: data.item.description ?? undefined,
          notes: data.item.notes ?? undefined,
          services: selectedServices,
          valueGbp: data.item.valueGbp,
          vatRate: Number(data.settings?.defaultVatRate ?? 20),
          companyName: data.settings?.companyName,
          companyAddress: data.settings?.address ?? undefined,
          companyPhone: data.settings?.phone ?? undefined,
          companyEmail: data.settings?.email ?? undefined,
          companyWebsite: data.settings?.website ?? undefined,
          vatNumber: data.settings?.vatNumber ?? undefined,
          defaultPaymentTerms: data.settings?.defaultPaymentTerms ?? undefined,
          legalEntityName: data.settings?.legalEntityName ?? undefined,
          logoDataUrl,
          signedByName: signerName.trim(),
          signedAt: new Date(),
          signatureDataUrl: signatureData,
          invoicingName: invoiceName.trim() || undefined,
          invoicingCompany: invoiceCompany.trim() || undefined,
          invoicingEmail: invoiceEmail.trim() || undefined,
          invoicingPhone: invoicePhone.trim() || undefined,
          invoicingAddress: invoiceAddress.trim() || undefined,
        });
        const filename = `${data.quote.quoteRef || "quote"}-signed.pdf`;
        pdf.save(filename);

        try {
          const pdfBlob = pdf.output("blob");
          const urlResp = await fetch(`${API}/api/storage/uploads/request-url`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: filename, size: pdfBlob.size, contentType: "application/pdf" }),
          });
          if (urlResp.ok) {
            const { uploadURL, objectPath } = await urlResp.json() as { uploadURL: string; objectPath: string };
            await fetch(uploadURL, { method: "PUT", body: pdfBlob, headers: { "Content-Type": "application/pdf" } });
            await fetch(`${API}/api/quotes/${token}/signed-pdf`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ signedPdfPath: objectPath }),
            });
          }
        } catch (uploadErr) {
          console.error("Failed to upload signed PDF copy — quote is still signed:", uploadErr);
        }
      }
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : "Failed to sign");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-4 border-red-700 border-t-transparent rounded-full" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-8 text-center">
          <div className="text-4xl mb-4">⚠️</div>
          <h1 className="text-xl font-bold text-slate-900 mb-2">Unable to load quote</h1>
          <p className="text-slate-500">{error}</p>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const isSigned = data.quote.status === "signed" || success;

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="bg-white border-b-4 border-red-700 py-5 px-6 shadow-sm">
        <div className="max-w-3xl mx-auto flex items-center justify-between">
          <div>
            {data.settings?.logoUrl
              ? <img src={`${API}/api/storage${data.settings.logoUrl}`} alt={data.settings?.companyName || "Logo"} className="max-h-14 max-w-[200px] object-contain" />
              : (
                <>
                  <h1 className="font-bold text-xl text-slate-900">{data.settings?.companyName || "Onn Point Civil Engineering"}</h1>
                  {(data.settings as unknown as Record<string,string>)?.tagline && (
                    <p className="text-slate-500 text-sm">{(data.settings as unknown as Record<string,string>).tagline}</p>
                  )}
                </>
              )
            }
          </div>
          {data.quote.quoteRef && (
            <div className="text-right">
              <p className="text-slate-400 text-xs uppercase tracking-wide">Fee Proposal</p>
              <p className="font-bold text-lg text-slate-900">{data.quote.quoteRef}</p>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">

        {isSigned && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-5 flex items-start gap-3">
            <span className="text-2xl">✅</span>
            <div>
              <h2 className="font-bold text-green-800 text-lg">Fee Proposal Accepted</h2>
              <p className="text-green-700 text-sm mt-1">
                {success
                  ? `Thank you, ${signerName}. Your signed copy has been downloaded.`
                  : `Signed by ${data.quote.signedByName} on ${new Date(data.quote.signedAt!).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}.`
                }
              </p>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl shadow-sm border border-slate-100 overflow-hidden">
          <div className="p-6 border-b border-slate-100">
            <h2 className="text-xl font-bold text-slate-900">{data.item.title}</h2>
            {data.item.siteAddress && <p className="text-slate-500 text-sm mt-1">📍 {data.item.siteAddress}</p>}
            {data.item.planningRef && <p className="text-slate-500 text-sm">Planning Ref: {data.item.planningRef}</p>}
          </div>

          {data.item.customFields?.overview && (
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Overview</h3>
              <p className="text-slate-700 text-sm whitespace-pre-wrap">{data.item.customFields.overview as string}</p>
            </div>
          )}

          {data.item.description && (
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Scope of Work</h3>
              <p className="text-slate-700 text-sm whitespace-pre-wrap">{data.item.description}</p>
            </div>
          )}

          {data.services.length > 0 && (
            <div className="p-6 border-b border-slate-100">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Fee Schedule</h3>
                {!isSigned && <p className="text-xs text-slate-400">Uncheck any services you do not wish to include</p>}
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100">
                    {!isSigned && <th className="w-8 pb-2" />}
                    <th className="text-left text-slate-600 font-medium pb-2">Service</th>
                    <th className="text-center text-slate-600 font-medium pb-2 w-12">Qty</th>
                    <th className="text-right text-slate-600 font-medium pb-2 w-24">Rate</th>
                    <th className="text-right text-slate-600 font-medium pb-2 w-24">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.services.map((s, i) => {
                    const included = isSigned ? selectedServices.includes(s) : includedIndices.has(i);
                    return (
                      <tr
                        key={i}
                        className={`border-b border-slate-50 transition-colors ${!included ? "opacity-40" : ""}`}
                        onClick={() => { if (!isSigned) toggleService(i); }}
                        style={{ cursor: isSigned ? "default" : "pointer" }}
                      >
                        {!isSigned && (
                          <td className="py-2 pr-2">
                            <input
                              type="checkbox"
                              checked={includedIndices.has(i)}
                              onChange={() => toggleService(i)}
                              onClick={e => e.stopPropagation()}
                              className="w-4 h-4 rounded border-slate-300 text-red-700 focus:ring-red-500 cursor-pointer"
                            />
                          </td>
                        )}
                        <td className={`py-2 ${!included ? "line-through text-slate-400" : "text-slate-800"}`}>{s.name}</td>
                        <td className={`py-2 text-center ${!included ? "text-slate-300" : "text-slate-600"}`}>{s.qty}</td>
                        <td className={`py-2 text-right ${!included ? "text-slate-300" : "text-slate-600"}`}>£{s.unitPrice.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
                        <td className={`py-2 text-right ${!included ? "line-through text-slate-300" : "text-slate-800"}`}>£{s.lineTotal.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {includedIndices.size === 0 && !isSigned && (
                <p className="mt-3 text-center text-xs text-amber-600 font-medium">Please include at least one service to proceed.</p>
              )}

              <div className="mt-4 space-y-1">
                <div className="flex justify-between text-sm text-slate-600">
                  <span>Subtotal (ex. VAT)</span>
                  <span>£{total.toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between text-sm text-slate-600">
                  <span>VAT ({vatRate}%)</span>
                  <span>£{(total * vatRate / 100).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between font-bold text-slate-900 text-base pt-2 border-t border-slate-200 mt-2">
                  <span>Total inc. VAT</span>
                  <span>£{(total * (1 + vatRate / 100)).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
                </div>
              </div>
            </div>
          )}

          {!data.services.length && data.item.valueGbp && (
            <div className="p-6 border-b border-slate-100">
              <div className="flex justify-between font-bold text-slate-900 text-lg">
                <span>Total Fee (ex. VAT)</span>
                <span>£{Number(data.item.valueGbp).toLocaleString("en-GB", { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          )}

          <div className="p-6 border-b border-slate-100">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-4">FAQ's</h3>
            <div className="space-y-4 text-sm">
              <div>
                <p className="font-semibold text-slate-800 mb-1">What do I need to provide to enable you to start design works?</p>
                <ul className="text-slate-600 space-y-0.5 ml-3">
                  {(() => {
                    const reqs = data.services.flatMap((s: { requirements?: string[] }) => s.requirements ?? []).filter(Boolean);
                    return reqs.length > 0
                      ? reqs.map((r: string, i: number) => <li key={i}>· {r}</li>)
                      : (<>
                          <li>· Proposed site drawings in DWG format — <span className="font-medium">Required</span></li>
                          <li>· Topographical Survey in DWG format — <span className="font-medium">Required</span> (if not available we can use Lidar data)</li>
                        </>);
                  })()}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-slate-800 mb-1">Exclusions</p>
                <ul className="text-slate-600 space-y-0.5 ml-3">
                  <li>· Any fees payable to Statutory Authorities</li>
                  <li>· Costs for obtaining public sewer records, recharged at cost</li>
                  <li>· Survey work of any existing drains or sewers</li>
                  <li>· Fees and charges of specialist consultants/suppliers</li>
                  <li>· Ordnance Survey MasterMap license costs (if required)</li>
                  <li>· Utility apparatus search and enquiry costs</li>
                  <li>· Additional work instructed beyond scope</li>
                </ul>
              </div>
              <div>
                <p className="font-semibold text-slate-800 mb-1">When will I receive the design package?</p>
                <p className="text-slate-600">On average our lead time is 4–5 weeks from appointment. We won't be able to schedule works until we have all required information.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-800 mb-1">Are there any additional charges?</p>
                <p className="text-slate-600">Additional charges will only arise if changes to the layout require starting over, or if the relevant authority requests additional information not covered in this proposal.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-800 mb-1">Does the fee include any third-party fees?</p>
                <p className="text-slate-600">Our fee proposals do not cover any third-party fees — these must be paid directly by the client.</p>
              </div>
              <div>
                <p className="font-semibold text-slate-800 mb-1">Applications</p>
                <p className="text-slate-600">Should any applications be required, we charge £95 +VAT p/h consultancy fee.</p>
              </div>
            </div>
          </div>

          {data.settings?.defaultPaymentTerms && (
            <div className="p-6 border-b border-slate-100 bg-slate-50">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Payment Terms</h3>
              <p className="text-slate-600 text-sm">{data.settings.defaultPaymentTerms}</p>
            </div>
          )}

          {data.item.notes && (
            <div className="p-6 border-b border-slate-100">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-1">Notes</h3>
              <p className="text-slate-600 text-sm whitespace-pre-wrap">{data.item.notes}</p>
            </div>
          )}
        </div>

        {!isSigned && (
          <>
            {/* Invoicing Details */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6 space-y-4">
              <div>
                <h2 className="font-bold text-slate-900 text-lg">Invoicing Details</h2>
                <p className="text-slate-500 text-sm mt-1">Please confirm or update your invoicing details. These will be used for all future correspondence and invoices.</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Contact Name *</label>
                  <input
                    type="text"
                    value={invoiceName}
                    onChange={e => setInvoiceName(e.target.value)}
                    placeholder="Full name"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Company Name</label>
                  <input
                    type="text"
                    value={invoiceCompany}
                    onChange={e => setInvoiceCompany(e.target.value)}
                    placeholder="Company (if applicable)"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Invoice Email *</label>
                  <input
                    type="email"
                    value={invoiceEmail}
                    onChange={e => setInvoiceEmail(e.target.value)}
                    placeholder="invoices@example.com"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Phone</label>
                  <input
                    type="tel"
                    value={invoicePhone}
                    onChange={e => setInvoicePhone(e.target.value)}
                    placeholder="Phone number"
                    className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Billing Address *</label>
                <textarea
                  value={invoiceAddress}
                  onChange={e => setInvoiceAddress(e.target.value)}
                  placeholder="Full billing address"
                  rows={3}
                  className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500 resize-none"
                />
              </div>
            </div>

            {/* Accept & Sign */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-100 p-6 space-y-5">
              <div>
                <h2 className="font-bold text-slate-900 text-lg">Accept & Sign</h2>
                <p className="text-slate-500 text-sm mt-1">By signing below you confirm acceptance of this fee proposal and authorise {data.settings?.companyName || "Onn Point Civil Engineering"} to proceed with the stated scope of services.</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Full Name *</label>
                <input
                  type="text"
                  value={signerName}
                  onChange={e => setSignerName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 focus:border-red-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-medium text-slate-700">Signature *</label>
                  <button
                    type="button"
                    onClick={() => { sigRef.current?.clear(); setCleared(c => !c); }}
                    className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
                  >
                    Clear
                  </button>
                </div>
                <div className="border-2 border-dashed border-slate-200 rounded-lg overflow-hidden bg-white">
                  <SignatureCanvas
                    ref={sigRef}
                    penColor="#1e293b"
                    canvasProps={{ className: "w-full", style: { width: "100%", height: 160, touchAction: "none" } }}
                  />
                </div>
                <p className="text-xs text-slate-400 mt-1">Draw your signature using your mouse or touchscreen</p>
              </div>

              <button
                onClick={handleSign}
                disabled={submitting || !signerName.trim() || !invoiceName.trim() || !invoiceEmail.trim() || !invoiceAddress.trim() || includedIndices.size === 0}
                className="w-full bg-red-700 hover:bg-red-800 disabled:bg-slate-300 text-white font-semibold py-3 rounded-lg transition-colors text-sm"
              >
                {submitting ? "Processing…" : "Sign & Accept Fee Proposal"}
              </button>

              {(!invoiceName.trim() || !invoiceEmail.trim() || !invoiceAddress.trim()) && (
                <p className="text-center text-xs text-amber-600">Please complete all required invoicing details above before signing.</p>
              )}

              {data.quote.expiresAt && (
                <p className="text-center text-xs text-slate-400">
                  This proposal expires on {new Date(data.quote.expiresAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
                </p>
              )}
            </div>
          </>
        )}

        <div className="text-center text-xs text-slate-400 pb-6">
          {data.settings?.companyName} · {data.settings?.address} · {data.settings?.phone}<br />
          {data.settings?.vatNumber && `VAT No: ${data.settings.vatNumber} · `}{data.settings?.website}
        </div>
      </div>
    </div>
  );
}
