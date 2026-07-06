export interface PerculatorPayload {
  clientName: string;
  siteAddress: string;
  clientEmail?: string | null;
  clientPhone?: string | null;
  clientCompany?: string | null;
  notes?: string | null;
  numPits?: number | null;
  pitType?: string | null;
}

export interface PerculatorResult {
  quoteId: string;
  ref: string;
  message: string;
}

export async function sendToPerculator(payload: PerculatorPayload): Promise<PerculatorResult> {
  const url = process.env.PERCULATOR_WEBHOOK_URL;
  const key = process.env.PERCULATOR_API_KEY;

  if (!url || url.includes("YOUR_DEPLOYED")) {
    throw new Error("PERCULATOR_WEBHOOK_URL is not configured. Update the secret with the deployed Percofield domain.");
  }
  if (!key) {
    throw new Error("PERCULATOR_API_KEY is not configured.");
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${key}`,
      "X-Requested-With": "XMLHttpRequest",
    },
    body: JSON.stringify(payload),
    redirect: "follow",
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`Perculator error ${response.status}: ${text}`);
  }

  return await response.json() as PerculatorResult;
}

export function isPercolationService(serviceName: string): boolean {
  return /percolat/i.test(serviceName);
}
