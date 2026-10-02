import * as fs from "node:fs";
import * as path from "node:path";
import type { Page } from "playwright";
import { sanitizeFilename } from "../utils/formatters.js";

export class EvidenceManager {
  private baseDir: string;

  constructor(reportsDir: string = "reports") {
    this.baseDir = path.resolve(process.cwd(), reportsDir, "screenshots");
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  async capture(options: {
    page: Page;
    url: string;
    viewport: string;
    ruleId: string;
    elementSelector?: string;
    suffix?: string;
  }): Promise<string | undefined> {
    try {
      const pageSlug = sanitizeFilename(options.url);
      const targetFolder = path.join(this.baseDir, pageSlug);
      if (!fs.existsSync(targetFolder)) {
        fs.mkdirSync(targetFolder, { recursive: true });
      }

      const safeRuleId = options.ruleId.replace(/\./g, "_");
      const timestamp = Date.now();
      const filename = `${options.viewport}_${safeRuleId}_${options.suffix || "fail"}_${timestamp}.png`;
      const fullPath = path.join(targetFolder, filename);

      if (options.elementSelector) {
        const locator = options.page.locator(options.elementSelector).first();
        const count = await locator.count();
        if (count > 0) {
          const isVisible = await locator.isVisible().catch(() => false);
          if (isVisible) {
            await locator.screenshot({ path: fullPath, timeout: 3000 });
            return path.relative(path.resolve(process.cwd(), "reports"), fullPath).replace(/\\/g, "/");
          }
        }
      }

      // Si no hay selector o no fue visible, screenshot de página completa
      await options.page.screenshot({ path: fullPath, fullPage: false, timeout: 5000 });
      return path.relative(path.resolve(process.cwd(), "reports"), fullPath).replace(/\\/g, "/");
    } catch (err) {
      console.warn(`[EvidenceManager] No se pudo capturar screenshot: ${(err as Error).message}`);
      return undefined;
    }
  }
}
