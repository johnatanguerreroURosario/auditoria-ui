import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import type { ViewportConfig } from "../models/config.js";

export interface BrowserManagerOptions {
  headed?: boolean;
}

export class BrowserManager {
  private browser: Browser | null = null;
  private headed: boolean;

  constructor(options: BrowserManagerOptions = {}) {
    this.headed = Boolean(options.headed);
  }

  async init(): Promise<void> {
    if (!this.browser) {
      this.browser = await chromium.launch({
        headless: !this.headed,
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-web-security",
        ],
      });
    }
  }

  async createContext(viewport: ViewportConfig): Promise<{ context: BrowserContext; page: Page }> {
    if (!this.browser) {
      await this.init();
    }
    const context = await this.browser!.newContext({
      viewport: {
        width: viewport.width,
        height: viewport.height,
      },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 AuditoriaWeb/1.0",
      ignoreHTTPSErrors: true,
    });

    const page = await context.newPage();
    return { context, page };
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }
}
