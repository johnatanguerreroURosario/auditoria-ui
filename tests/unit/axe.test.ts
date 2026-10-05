import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AxeAuditRule } from "../../src/rules/accessibility/axe.js";
import { loadConfiguration } from "../../src/core/config-loader.js";
import { buildContext } from "../helpers/context.js";

describe("AxeAuditRule (accesibilidad)", () => {
  let browser: Browser;
  let page: Page;
  const rule = new AxeAuditRule();

  const config = () => {
    const c = loadConfiguration();
    c.rules = { ...c.rules, accessibility: { axeRules: ["image-alt", "color-contrast", "button-name"] } };
    return c;
  };

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
    // AxeBuilder requiere una página creada desde browser.newContext()
    page = await (await browser.newContext()).newPage();
  });
  afterAll(async () => {
    await browser.close();
  });

  const doc = (body: string) => `<!DOCTYPE html><html lang="es"><head><title>t</title></head><body><main>${body}</main></body></html>`;

  it("reporta violaciones (image-alt) y también las reglas superadas", async () => {
    await page.setContent(doc(`<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><button>OK</button>`));
    const results = await rule.run(buildContext(page, { config: config() }));
    const fail = results.find((r) => r.ruleId === "axe.image-alt");
    expect(fail?.status).toBe("failed");
    expect(results.some((r) => r.ruleId === "axe.button-name" && r.status === "passed")).toBe(true);
  });

  it("detecta bajo contraste e incluye los datos de color en metadata", async () => {
    await page.setContent(doc(`<p style="color:#bbb;background:#fff">Lorem ipsum</p>`));
    const results = await rule.run(buildContext(page, { config: config() }));
    const fail = results.find((r) => r.ruleId === "axe.color-contrast" && r.status === "failed");
    expect(fail).toBeDefined();
    expect(fail?.metadata?.colorContrast).toBeDefined();
  });

  it("no reporta contenido dentro de contenedores excluidos", async () => {
    await page.setContent(
      doc(`<div class="header__top"><div><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></div></div>`)
    );
    const results = await rule.run(
      buildContext(page, { config: config(), exclusions: { global: [".header__top"] } })
    );
    expect(results.some((r) => r.ruleId === "axe.image-alt" && r.status === "failed")).toBe(false);
  });

  it("página accesible no produce violaciones", async () => {
    await page.setContent(doc(`<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="ok"><p style="color:#000;background:#fff">Texto</p>`));
    const results = await rule.run(buildContext(page, { config: config() }));
    expect(results.filter((r) => r.status === "failed")).toHaveLength(0);
  });
});
