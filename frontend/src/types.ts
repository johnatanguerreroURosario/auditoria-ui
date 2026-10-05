// ── Shared types mirroring the backend models ──────────────────────────────

export type AuditStatus = "passed" | "failed" | "warning" | "error" | "not-applicable";
export type AuditSeverity = "critical" | "high" | "medium" | "low" | "info";
export type AuditCategory =
  | "accessibility"
  | "typography"
  | "responsive"
  | "images"
  | "interaction"
  | "visualIdentity"
  | "system";

export interface AuditResult {
  ruleId: string;
  category: AuditCategory | string;
  name: string;
  status: AuditStatus;
  severity: AuditSeverity;
  message: string;
  url: string;
  viewport?: string;
  selector?: string;
  htmlSnippet?: string;
  expected?: string;
  actual?: string;
  wcag?: string;
  recommendation?: string;
  screenshotPath?: string;
  metadata?: Record<string, unknown>;
  timestamp?: string;
}

export interface UrlTarget {
  url: string;
  name?: string;
  type?: string;
}

export interface ViewportConfig {
  name: string;
  width: number;
  height: number;
}

export interface RulesToggleConfig {
  accessibility?: { axe?: boolean; altText?: boolean; headings?: boolean; keyboard?: boolean };
  typography?: { fontFamily?: boolean; fontSize?: boolean };
  responsive?: { horizontalOverflow?: boolean };
  images?: { maxSize?: boolean; format?: boolean };
  interaction?: { menus?: boolean; links?: boolean; buttons?: boolean };
  visualIdentity?: { colors?: boolean; fonts?: boolean };
}

/**
 * Selectores CSS a omitir durante la auditoría.
 * Se fusionan con los definidos en exclusions.yaml del servidor.
 */
export interface ExclusionsConfig {
  global: string[];
  accessibility?: string[];
  typography?: string[];
  visualIdentity?: string[];
  images?: string[];
  interaction?: string[];
  responsive?: string[];
  [category: string]: string[] | undefined;
}

export interface AuditSessionStatus {
  id: string;
  status: "queued" | "running" | "completed" | "error";
  progress: {
    currentUrl: string;
    currentViewport: string;
    currentRule: string;
    completedRules: number;
    totalRules: number;
    log: string[];
  };
  durationMs?: number;
  error?: string;
  startedAt: string;
  resultsCount: number;
  results?: AuditResult[];
}

export interface RuleDescriptor {
  id: string;
  name: string;
  category: AuditCategory | string;
  description: string;
}

// ── Category metadata ───────────────────────────────────────────────────────
export const CATEGORY_LABELS: Record<string, string> = {
  accessibility: "Accesibilidad",
  typography: "Tipografía",
  responsive: "Responsive",
  images: "Imágenes",
  interaction: "Interacción",
  visualIdentity: "Identidad Visual",
  system: "Sistema",
};

export const STATUS_LABELS: Record<AuditStatus, string> = {
  passed: "Superado",
  failed: "Fallido",
  warning: "Advertencia",
  error: "Error técnico",
  "not-applicable": "No aplica",
};

export const SEVERITY_LABELS: Record<AuditSeverity, string> = {
  critical: "Crítico",
  high: "Alto",
  medium: "Medio",
  low: "Bajo",
  info: "Info",
};
