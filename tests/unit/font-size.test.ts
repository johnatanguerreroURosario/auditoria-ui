import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FontSizeRule } from "../../src/rules/typography/font-size.js";
import type { AuditContext } from "../../src/models/rule.js";
import { loadConfiguration } from "../../src/core/config-loader.js";

describe("FontSizeRule", () => {
  let browser: Browser;
  let page: Page;
  const rule = new FontSizeRule();
  const config = loadConfiguration();

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
    page = await browser.newPage();
  });

  afterAll(async () => {
    await browser.close();
  });

  it("debe fallar si el texto general es menor al umbral configurado (16px)", async () => {
    await page.setContent(`
      <html>
        <body>
          <main>
            <p style="font-size: 11px;">Este es un párrafo de texto suficientemente largo para ser evaluado como cuerpo.</p>
          </main>
        </body>
      </html>
    `);

    const context: AuditContext = {
      page,
      target: { url: "http://test.local", name: "Test", type: "general" },
      viewport: { name: "desktop", width: 1440, height: 900 },
      config,
      interceptedImages: new Map(),
      saveScreenshot: async () => undefined,
      exclusions: { global: [] },
      isExcluded: () => false,
    };

    const results = await rule.run(context);
    const bodyFail = results.find((r) => r.ruleId.includes("body"));

    expect(bodyFail).toBeDefined();
    expect(bodyFail?.status).toBe("failed");
    expect(bodyFail?.actual).toBe("11px");
    expect(bodyFail?.expected).toBe(">= 16px");
  });

  it("debe aprobar cuando los elementos cumplen con los tamaños mínimos", async () => {
    await page.setContent(`
      <html>
        <body>
          <h1>Título Grande Principal</h1>
          <main>
            <p style="font-size: 16px;">Texto de párrafo con tamaño de 16 píxeles que cumple con los lineamientos mínimos.</p>
            <button style="font-size: 14px;">Botón de Acción</button>
          </main>
        </body>
      </html>
    `);

    const context: AuditContext = {
      page,
      target: { url: "http://test.local", name: "Test", type: "general" },
      viewport: { name: "desktop", width: 1440, height: 900 },
      config,
      interceptedImages: new Map(),
      saveScreenshot: async () => undefined,
      exclusions: { global: [] },
      isExcluded: () => false,
    };

    const results = await rule.run(context);
    const failures = results.filter((r) => r.status === "failed");

    expect(failures.length).toBe(0);
  });
});
