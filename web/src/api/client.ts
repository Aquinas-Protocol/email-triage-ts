import {
  CriteriaDoc,
  CullCandidate,
  CullScan,
  DecisionInput,
  SaveScanResult,
  ScanSummary,
  SpamSignal,
} from './types';

// Relative paths only: same-origin in prod (served from public/), proxied in dev.
const BASE = '/api/email-cull';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let detail: string = res.statusText;
    try {
      const body = await res.json();
      const m = body?.message ?? body?.error;
      if (m) detail = Array.isArray(m) ? m.join(', ') : String(m);
    } catch {
      /* non-JSON error body — keep statusText */
    }
    throw new ApiError(res.status, detail);
  }
  return (await res.json()) as T;
}

const JSON_HEADERS = { 'Content-Type': 'application/json' };

export const api = {
  listScans: (limit?: number) =>
    fetch(`${BASE}/scans${limit ? `?limit=${limit}` : ''}`).then((r) =>
      handle<{ scans: ScanSummary[] }>(r),
    ),

  getScan: (id: string) =>
    fetch(`${BASE}/scans/${encodeURIComponent(id)}`).then((r) =>
      handle<{ scan: CullScan; candidates: CullCandidate[] }>(r),
    ),

  setDecisions: (id: string, decisions: DecisionInput[]) =>
    fetch(`${BASE}/scans/${encodeURIComponent(id)}/decisions`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify({ decisions }),
    }).then((r) => handle<{ updated: number; ignored: number }>(r)),

  apply: (id: string) =>
    fetch(`${BASE}/scans/${encodeURIComponent(id)}/apply`, { method: 'POST' }).then((r) =>
      handle<CullScan>(r),
    ),

  dismiss: (id: string) =>
    fetch(`${BASE}/scans/${encodeURIComponent(id)}/dismiss`, { method: 'POST' }).then((r) =>
      handle<{ dismissed: boolean }>(r),
    ),

  getCriteria: () => fetch(`${BASE}/criteria`).then((r) => handle<CriteriaDoc>(r)),

  setCullFlag: (body: { threshold: number; signals: SpamSignal[] }) =>
    fetch(`${BASE}/criteria/cull-flag`, {
      method: 'POST',
      headers: JSON_HEADERS,
      body: JSON.stringify(body),
    }).then((r) => handle<CriteriaDoc>(r)),

  triggerScan: () => fetch(`${BASE}/scan`, { method: 'POST' }).then((r) => handle<SaveScanResult>(r)),
};
