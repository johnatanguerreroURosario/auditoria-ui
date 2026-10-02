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
