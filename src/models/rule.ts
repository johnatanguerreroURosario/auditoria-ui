import type { Page } from "playwright";
import type { AuditCategory, AuditResult } from "./audit-result.js";
import type { AppConfig, ExclusionsConfig, UrlTarget, ViewportConfig } from "./config.js";

export interface NetworkImageCapture {
  url: string;
  sizeBytes: number;
  contentType: string;
}

export interface AuditContext {
  page: Page;
  target: UrlTarget;
  viewport: ViewportConfig;
  config: AppConfig;
  interceptedImages: Map<string, NetworkImageCapture>;
  saveScreenshot(options?: {
    elementSelector?: string;
    suffix?: string;
  }): Promise<string | undefined>;

  /**
   * Selectores CSS que deben omitirse durante la auditoría.
   * Acceso rápido a `config.exclusions`.
   */
  exclusions: ExclusionsConfig;

  /**
   * Devuelve `true` si el selector dado está cubierto por las exclusiones
   * globales o las de la categoría indicada.
   *
   * @example
   *   if (context.isExcluded(".header__top a", "accessibility")) return [];
   */
  isExcluded(selector: string, category?: string): boolean;
}

export interface AuditRule {
  readonly id: string;
  readonly name: string;
  readonly category: AuditCategory | string;
  readonly description: string;

  run(context: AuditContext): Promise<AuditResult[]>;
}
