import type {
  AuditResult,
  AuditSessionStatus,
  ExclusionsConfig,
  RuleDescriptor,
  RulesToggleConfig,
  UrlTarget,
  ViewportConfig,
} from "./types";

const BASE = "/api";

async function fetchJSON<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body?.error ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

// ── Fetch the available rule catalog ───────────────────────────────────────
export async function fetchRules(): Promise<RuleDescriptor[]> {
  return fetchJSON<RuleDescriptor[]>(`${BASE}/rules`);
}

export async function fetchAxeRules(): Promise<RuleDescriptor[]> {
  return fetchJSON<RuleDescriptor[]>(`${BASE}/axe-rules`);
}

// ── Fetch active exclusions from server config ──────────────────────────────
export async function fetchExclusions(): Promise<ExclusionsConfig> {
  return fetchJSON<ExclusionsConfig>(`${BASE}/exclusions`);
}

// ── Start a new audit session ──────────────────────────────────────────────
export interface StartAuditParams {
  projectName?: string;
  urls: UrlTarget[];
  viewports?: ViewportConfig[];
  rules?: RulesToggleConfig;
  filterCategory?: string;
  /** Exclusiones adicionales desde la UI (se fusionan con exclusions.yaml) */
  exclusions?: Partial<ExclusionsConfig>;
  /** Colores adicionales permitidos (hex, rgb, rgba) fusionados con visual-identity.yaml */
  additionalColors?: string[];
}

export async function startAudit(params: StartAuditParams): Promise<{ sessionId: string }> {
  return fetchJSON<{ sessionId: string }>(`${BASE}/audit`, {
    method: "POST",
    body: JSON.stringify(params),
  });
}

// ── Poll session status ─────────────────────────────────────────────────────
export async function fetchAuditStatus(sessionId: string): Promise<AuditSessionStatus> {
  return fetchJSON<AuditSessionStatus>(`${BASE}/audit/${sessionId}/status`);
}

// ── Retrieve final results ──────────────────────────────────────────────────
export async function fetchAuditResults(sessionId: string): Promise<{ results: AuditResult[] }> {
  return fetchJSON<{ results: AuditResult[] }>(`${BASE}/audit/${sessionId}/results`);
}

// ── Download HTML report ────────────────────────────────────────────────────
export function downloadHtmlReport(sessionId: string): void {
  window.open(`${BASE}/audit/${sessionId}/report/html`, "_blank");
}

// ── Download Excel report ───────────────────────────────────────────────────
export function downloadExcelReport(sessionId: string): void {
  window.open(`${BASE}/audit/${sessionId}/report/excel`, "_blank");
}

// ── Clear session from server memory ───────────────────────────────────────
export async function clearAuditSession(sessionId: string): Promise<void> {
  await fetchJSON<{ ok: boolean }>(`${BASE}/audit/${sessionId}`, { method: "DELETE" });
}
