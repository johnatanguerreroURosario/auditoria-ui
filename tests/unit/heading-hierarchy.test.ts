import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { HeadingHierarchyRule } from "../../src/rules/accessibility/headings.js";
import type { AuditContext } from "../../src/models/rule.js";
import { loadConfiguration } from "../../src/core/config-loader.js";

describe("HeadingHierarchyRule", () => {
  let browser: Browser;
  let page: Page;
  const rule = new HeadingHierarchyRule();
  const config = loadConfiguration();

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
    page = await browser.newPage();
  });

  afterAll(async () => {
    await browser.close();
  });

  it("debe fallar si falta el encabezado H1", async () => {
    await page.setContent(`
      <html>
        <body>
          <h2>Subtítulo de sección</h2>
          <p>Contenido sin H1 principal.</p>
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
    const missingH1 = results.find((r) => r.ruleId.includes("missing-h1"));

    expect(missingH1).toBeDefined();
    expect(missingH1?.status).toBe("failed");
    expect(missingH1?.severity).toBe("high");
  });

  it("debe detectar un salto incorrecto de jerarquía (H1 -> H3)", async () => {
    await page.setContent(`
      <html>
        <body>
          <h1>Título Principal</h1>
          <h3>Salto incorrecto a H3 sin H2 intermedio</h3>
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
    const skipped = results.find((r) => r.ruleId.includes("skipped-level"));

    expect(skipped).toBeDefined();
    expect(skipped?.status).toBe("failed");
    expect(skipped?.actual).toContain("<h3");
  });

  it("debe superar la prueba cuando la jerarquía es correcta (H1 -> H2 -> H3)", async () => {
    await page.setContent(`
      <html>
        <body>
          <h1>Portal Web Principal</h1>
          <h2>Sección de Noticias</h2>
          <h3>Detalle de la Nota</h3>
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
    const failedResults = results.filter((r) => r.status === "failed");

    expect(failedResults.length).toBe(0);
    const passed = results.find((r) => r.status === "passed");
    expect(passed).toBeDefined();
  });
});
