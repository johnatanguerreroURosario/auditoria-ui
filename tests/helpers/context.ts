import type { Page } from "playwright";
import type { AuditContext, NetworkImageCapture } from "../../src/models/rule.js";
import type { AppConfig, ExclusionsConfig } from "../../src/models/config.js";
import { loadConfiguration } from "../../src/core/config-loader.js";

export interface BuildContextOptions {
  exclusions?: ExclusionsConfig;
  images?: Record<string, number>; // url -> bytes
  config?: AppConfig;
}

/** Construye un AuditContext mínimo para probar reglas de forma aislada. */
export function buildContext(page: Page, opts: BuildContextOptions = {}): AuditContext {
  const interceptedImages = new Map<string, NetworkImageCapture>();
  for (const [url, sizeBytes] of Object.entries(opts.images ?? {})) {
    interceptedImages.set(url, { url, sizeBytes, contentType: "image/png" });
  }
  return {
    page,
    target: { url: "http://test.local", name: "Test", type: "general" },
    viewport: { name: "desktop", width: 1440, height: 900 },
    config: opts.config ?? loadConfiguration(),
    interceptedImages,
    saveScreenshot: async () => undefined,
    exclusions: opts.exclusions ?? { global: [] },
    isExcluded: () => false,
  };
}
