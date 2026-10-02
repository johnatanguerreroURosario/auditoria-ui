import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ImageSizeRule } from "../../src/rules/images/image-size.js";
import type { AuditContext, NetworkImageCapture } from "../../src/models/rule.js";
import { loadConfiguration } from "../../src/core/config-loader.js";

describe("ImageSizeRule", () => {
  let browser: Browser;
  let page: Page;
  const rule = new ImageSizeRule();
  const config = loadConfiguration();

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
    page = await browser.newPage();
  });

  afterAll(async () => {
    await browser.close();
  });

  it("debe fallar si una imagen estándar supera el límite configurado de 300 KB", async () => {
    await page.setContent(`
      <html>
        <body>
          <img id="test-banner" src="https://example.com/heavy-image.png" alt="Banner">
        </body>
      </html>
    `);

    // Simulamos que la red interceptó 600 KB
    const interceptedImages = new Map<string, NetworkImageCapture>();
    interceptedImages.set("https://example.com/heavy-image.png", {
      url: "https://example.com/heavy-image.png",
      sizeBytes: 600 * 1024,
      contentType: "image/png",
    });

    const context: AuditContext = {
      page,
      target: { url: "http://test.local", name: "Test", type: "general" },
      viewport: { name: "desktop", width: 1440, height: 900 },
      config,
      interceptedImages,
      saveScreenshot: async () => undefined,
      exclusions: { global: [] },
      isExcluded: () => false,
    };

    const results = await rule.run(context);
    const fail = results.find((r) => r.status === "failed");

    expect(fail).toBeDefined();
    expect(fail?.actual).toContain("600.0 KB");
    expect(fail?.expected).toContain("< 300 KB");
  });

  it("debe aprobar si la imagen pesa menos del umbral permitido", async () => {
    await page.setContent(`
      <html>
        <body>
          <img id="small-icon" src="https://example.com/light-icon.png" alt="Icono">
        </body>
      </html>
    `);

    const interceptedImages = new Map<string, NetworkImageCapture>();
    interceptedImages.set("https://example.com/light-icon.png", {
      url: "https://example.com/light-icon.png",
      sizeBytes: 45 * 1024, // 45 KB
      contentType: "image/png",
    });

    const context: AuditContext = {
      page,
      target: { url: "http://test.local", name: "Test", type: "general" },
      viewport: { name: "desktop", width: 1440, height: 900 },
      config,
      interceptedImages,
      saveScreenshot: async () => undefined,
      exclusions: { global: [] },
      isExcluded: () => false,
    };

    const results = await rule.run(context);
    const fail = results.find((r) => r.status === "failed");
    expect(fail).toBeUndefined();

    const pass = results.find((r) => r.status === "passed");
    expect(pass).toBeDefined();
  });
});
