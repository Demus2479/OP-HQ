import { useState, useRef, useEffect } from "react";

const API = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL
  : `${window.location.origin}/api`;

type FormState = "idle" | "submitting" | "success" | "error";

interface UploadedFile {
  name: string;
  objectPath: string;
}

export default function EnquiryFormPage() {
  const [form, setForm] = useState({
    name: "", company: "", email: "", phone: "", siteAddress: "", message: "",
  });
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [state, setState] = useState<FormState>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [companyInfo, setCompanyInfo] = useState({
    companyName: "Onn Point Civil Engineering",
    tagline: "Civil Engineering Design Consultancy",
    logoUrl: null as string | null,
  });

  useEffect(() => {
    fetch(`${API}/public/settings`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.companyName) setCompanyInfo(data); })
      .catch(() => {});
  }, []);

  function set(field: keyof typeof form, value: string) {
    setForm(f => ({ ...f, [field]: value }));
    if (fieldErrors[field]) setFieldErrors(e => ({ ...e, [field]: undefined }));
  }

  function validate(): Partial<Record<keyof typeof form, string>> {
    const errs: Partial<Record<keyof typeof form, string>> = {};
    if (!form.name.trim()) errs.name = "Full name is required.";
    if (!form.email.trim()) {
      errs.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = "Please enter a valid email address.";
    }
    if (form.phone.trim() && !/^[\d\s\+\-\(\)]{7,20}$/.test(form.phone.trim())) {
      errs.phone = "Please enter a valid phone number.";
    }
    return errs;
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    setSelectedFiles(prev => {
      const existing = new Set(prev.map(f => f.name + f.size));
      const fresh = picked.filter(f => !existing.has(f.name + f.size));
      return [...prev, ...fresh];
    });
    e.target.value = "";
  }

  function removeFile(index: number) {
    setSelectedFiles(prev => prev.filter((_, i) => i !== index));
  }

  async function uploadFile(file: File): Promise<UploadedFile> {
    const urlResp = await fetch(
      `${API}/public/upload-url?name=${encodeURIComponent(file.name)}&contentType=${encodeURIComponent(file.type || "application/octet-stream")}`,
    );
    if (!urlResp.ok) throw new Error(`Failed to get upload URL for ${file.name}`);
    const { uploadURL, objectPath } = await urlResp.json() as { uploadURL: string; objectPath: string };

    const putResp = await fetch(uploadURL, {
      method: "PUT",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    if (!putResp.ok) throw new Error(`Failed to upload ${file.name}`);

    return { name: file.name, objectPath };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) { setFieldErrors(errs); return; }
    setState("submitting");
    setErrorMsg("");
    try {
      let uploadedFiles: UploadedFile[] = [];
      if (selectedFiles.length > 0) {
        uploadedFiles = await Promise.all(selectedFiles.map(uploadFile));
      }

      const r = await fetch(`${API}/public/enquiry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, files: uploadedFiles.length > 0 ? uploadedFiles : undefined }),
      });
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? "Submission failed");
      }
      setState("success");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Something went wrong");
      setState("error");
    }
  }

  if (state === "success") {
    return (
      <div style={styles.page}>
        <div style={styles.card}>
          <div style={styles.successIcon}>✓</div>
          <h2 style={styles.successTitle}>Enquiry received!</h2>
          <p style={styles.successText}>
            Thank you for getting in touch. A member of the Onn Point team will
            review your enquiry and be in contact shortly.
          </p>
        </div>
        <p style={styles.footer}>{companyInfo.companyName}{companyInfo.tagline ? ` · ${companyInfo.tagline}` : ""}</p>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <div style={styles.card}>
        <div style={styles.header}>
          <div style={styles.logoBar}>
            {companyInfo.logoUrl
              ? <img src={`${API}/api/storage${companyInfo.logoUrl}`} alt={companyInfo.companyName} style={{ maxHeight: 40, maxWidth: 180, objectFit: "contain" }} />
              : (
                <>
                  <span style={styles.logoText}>{companyInfo.companyName.toUpperCase()}</span>
                  {companyInfo.tagline && <span style={styles.logoSub}>{companyInfo.tagline.toUpperCase()}</span>}
                </>
              )
            }
          </div>
          <h1 style={styles.title}>New Project Enquiry</h1>
          <p style={styles.subtitle}>
            Fill in the form below and our team will be in touch to discuss your project.
          </p>
        </div>

        <form onSubmit={handleSubmit} style={styles.form} noValidate>
          <div style={styles.row}>
            <Field label="Full Name *" id="name" error={fieldErrors.name}>
              <input
                id="name" type="text" required placeholder="e.g. John Smith"
                value={form.name} onChange={e => set("name", e.target.value)}
                style={{ ...styles.input, ...(fieldErrors.name ? styles.inputError : {}) }}
              />
            </Field>
            <Field label="Company / Organisation" id="company">
              <input
                id="company" type="text" placeholder="e.g. Smith Developments Ltd"
                value={form.company} onChange={e => set("company", e.target.value)}
                style={styles.input}
              />
            </Field>
          </div>

          <div style={styles.row}>
            <Field label="Email Address *" id="email" error={fieldErrors.email}>
              <input
                id="email" type="email" required placeholder="e.g. john@example.com"
                value={form.email} onChange={e => set("email", e.target.value)}
                style={{ ...styles.input, ...(fieldErrors.email ? styles.inputError : {}) }}
              />
            </Field>
            <Field label="Phone Number" id="phone" error={fieldErrors.phone}>
              <input
                id="phone" type="tel" placeholder="e.g. 07700 900 000"
                value={form.phone} onChange={e => set("phone", e.target.value)}
                style={{ ...styles.input, ...(fieldErrors.phone ? styles.inputError : {}) }}
              />
            </Field>
          </div>

          <Field label="Site / Project Address" id="siteAddress">
            <input
              id="siteAddress" type="text" placeholder="e.g. 14 High Street, Birmingham, B1 1AA"
              value={form.siteAddress} onChange={e => set("siteAddress", e.target.value)}
              style={styles.input}
            />
          </Field>

          <Field label="Tell us about your project" id="message">
            <textarea
              id="message" rows={4}
              placeholder="Describe your project, the work required, any planning considerations, timescales etc."
              value={form.message} onChange={e => set("message", e.target.value)}
              style={{ ...styles.input, resize: "vertical", minHeight: 100 }}
            />
          </Field>

          <Field label="Supporting Documents" id="files">
            <div style={styles.fileZone}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                style={styles.fileBtn}
              >
                <span style={{ fontSize: 18, lineHeight: 1 }}>📎</span>
                <span>Attach files</span>
              </button>
              <span style={styles.fileHint}>
                Plans, drawings, site photos — any relevant documents (PDF, DWG, JPG, PNG)
              </span>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.dwg,.dxf,.jpg,.jpeg,.png,.gif,.doc,.docx,.xls,.xlsx,.zip"
                style={{ display: "none" }}
                onChange={handleFileChange}
              />
            </div>
            {selectedFiles.length > 0 && (
              <ul style={styles.fileList}>
                {selectedFiles.map((file, i) => (
                  <li key={i} style={styles.fileItem}>
                    <span style={styles.fileIcon}>📄</span>
                    <span style={styles.fileName}>{file.name}</span>
                    <span style={styles.fileSize}>({(file.size / 1024).toFixed(0)} KB)</span>
                    <button
                      type="button"
                      onClick={() => removeFile(i)}
                      style={styles.fileRemove}
                      aria-label="Remove file"
                    >✕</button>
                  </li>
                ))}
              </ul>
            )}
          </Field>

          {state === "error" && (
            <p style={styles.errorMsg}>{errorMsg || "Something went wrong — please try again."}</p>
          )}

          <button
            type="submit"
            disabled={state === "submitting" || !form.name.trim() || !form.email.trim()}
            style={{
              ...styles.submitBtn,
              ...(state === "submitting" ? styles.submitBtnDisabled : {}),
            }}
          >
            {state === "submitting"
              ? (selectedFiles.length > 0 ? `Uploading ${selectedFiles.length} file${selectedFiles.length > 1 ? "s" : ""}…` : "Submitting…")
              : "Submit Enquiry"}
          </button>
        </form>
      </div>
      <p style={styles.footer}>{companyInfo.companyName}{companyInfo.tagline ? ` · ${companyInfo.tagline}` : ""}</p>
    </div>
  );
}

function Field({ label, id, error, children }: { label: string; id: string; error?: string; children: React.ReactNode }) {
  return (
    <div style={styles.field}>
      <label htmlFor={id} style={styles.label}>{label}</label>
      {children}
      {error && <span style={styles.fieldError}>{error}</span>}
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#f8fafc",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "flex-start",
    padding: "32px 16px 48px",
    fontFamily: "Inter, system-ui, -apple-system, sans-serif",
    boxSizing: "border-box",
  },
  card: {
    background: "#ffffff",
    borderRadius: 16,
    boxShadow: "0 4px 24px rgba(0,0,0,0.08)",
    padding: "40px 40px 36px",
    width: "100%",
    maxWidth: 680,
  },
  header: {
    marginBottom: 32,
  },
  logoBar: {
    display: "flex",
    alignItems: "baseline",
    gap: 8,
    marginBottom: 20,
  },
  logoText: {
    fontWeight: 800,
    fontSize: 18,
    letterSpacing: "0.06em",
    color: "#0f172a",
  },
  logoSub: {
    fontWeight: 500,
    fontSize: 10,
    letterSpacing: "0.15em",
    color: "#64748b",
    textTransform: "uppercase" as const,
  },
  title: {
    fontSize: 24,
    fontWeight: 700,
    color: "#0f172a",
    margin: "0 0 8px",
  },
  subtitle: {
    fontSize: 14,
    color: "#64748b",
    margin: 0,
    lineHeight: 1.5,
  },
  form: {
    display: "flex",
    flexDirection: "column",
    gap: 20,
  },
  row: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: 16,
  },
  field: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: 600,
    color: "#374151",
    letterSpacing: "0.01em",
  },
  input: {
    border: "1.5px solid #e2e8f0",
    borderRadius: 8,
    padding: "10px 12px",
    fontSize: 14,
    color: "#0f172a",
    background: "#f8fafc",
    outline: "none",
    width: "100%",
    boxSizing: "border-box" as const,
    fontFamily: "inherit",
    transition: "border-color 0.15s",
  },
  fileZone: {
    border: "1.5px dashed #cbd5e1",
    borderRadius: 8,
    padding: "14px 16px",
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "#f8fafc",
    flexWrap: "wrap" as const,
  } as React.CSSProperties,
  fileBtn: {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    background: "#fff",
    border: "1.5px solid #e2e8f0",
    borderRadius: 6,
    padding: "7px 14px",
    fontSize: 13,
    fontWeight: 600,
    color: "#374151",
    cursor: "pointer",
    fontFamily: "inherit",
    flexShrink: 0,
    whiteSpace: "nowrap" as const,
  },
  fileHint: {
    fontSize: 12,
    color: "#94a3b8",
    lineHeight: 1.4,
  },
  fileList: {
    listStyle: "none",
    margin: "8px 0 0",
    padding: 0,
    display: "flex",
    flexDirection: "column" as const,
    gap: 6,
  },
  fileItem: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    background: "#f1f5f9",
    borderRadius: 6,
    padding: "6px 10px",
    fontSize: 13,
  },
  fileIcon: {
    fontSize: 14,
    flexShrink: 0,
  },
  fileName: {
    flex: 1,
    color: "#0f172a",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap" as const,
  },
  fileSize: {
    color: "#94a3b8",
    fontSize: 11,
    flexShrink: 0,
  },
  fileRemove: {
    background: "none",
    border: "none",
    color: "#94a3b8",
    cursor: "pointer",
    fontSize: 13,
    padding: "0 2px",
    lineHeight: 1,
    flexShrink: 0,
    fontFamily: "inherit",
  },
  submitBtn: {
    background: "#b91c1c",
    color: "#ffffff",
    border: "none",
    borderRadius: 8,
    padding: "13px 24px",
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
    letterSpacing: "0.01em",
    marginTop: 4,
    transition: "background 0.15s",
  },
  submitBtnDisabled: {
    background: "#94a3b8",
    cursor: "not-allowed",
  },
  inputError: {
    borderColor: "#dc2626",
    background: "#fff5f5",
  },
  fieldError: {
    color: "#dc2626",
    fontSize: 12,
    marginTop: 2,
  },
  successIcon: {
    width: 56,
    height: 56,
    borderRadius: "50%",
    background: "#dcfce7",
    color: "#16a34a",
    fontSize: 26,
    fontWeight: 700,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: 700,
    color: "#0f172a",
    margin: "0 0 10px",
  },
  successText: {
    fontSize: 15,
    color: "#475569",
    lineHeight: 1.6,
    margin: 0,
    maxWidth: 440,
  },
  errorMsg: {
    color: "#dc2626",
    fontSize: 13,
    margin: 0,
    padding: "8px 12px",
    background: "#fef2f2",
    borderRadius: 6,
    border: "1px solid #fecaca",
  },
  footer: {
    marginTop: 20,
    fontSize: 12,
    color: "#94a3b8",
    textAlign: "center" as const,
  },
};
