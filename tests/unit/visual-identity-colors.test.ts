import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { VisualIdentityColorsRule } from "../../src/rules/visual-identity/colors.js";
import { buildContext } from "../helpers/context.js";

describe("VisualIdentityColorsRule", () => {
  let browser: Browser;
  let page: Page;
  const rule = new VisualIdentityColorsRule();

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
    page = await browser.newPage();
  });

  afterAll(async () => {
    await browser.close();
  });

  it("detecta colores de texto y de fondo fuera de la paleta institucional", async () => {
    await page.setContent(`
      <body style="background:#FFFFFF; color:#000000;">
        <section style="background:#123456; padding:20px;">
          <p style="color:#00FF00;">Texto fuera de paleta</p>
        </section>
      </body>
    `);

    const results = await rule.run(buildContext(page));
    const textWarn = results.find(
      (r) => r.ruleId === "visualIdentity.colors.text-color-deviation" && r.actual === "#00FF00"
    );
    const bgWarn = results.find(
      (r) => r.ruleId === "visualIdentity.colors.bg-color-deviation" && r.actual === "#123456"
    );

    expect(textWarn).toBeDefined();
    expect(bgWarn).toBeDefined();
  });

  it("acepta colores adicionales configurados en HEX, RGB y RGBA", async () => {
    await page.setContent(`
      <body style="background:#FFFFFF; color:#000000;">
        <section style="background:rgb(18, 52, 86); padding:20px;">
          <p style="color:#00AAFF;">Texto con color adicional</p>
          <span style="color:rgba(255, 102, 0, 0.9);">Otro adicional</span>
        </section>
      </body>
    `);

    const ctx = buildContext(page);
    ctx.config.visualIdentity.colors.custom = ["#123456", "rgb(0, 170, 255)", "rgba(255, 102, 0, 0.9)"];

    const results = await rule.run(ctx);
    expect(results.some((r) => r.status === "warning")).toBe(false);
    expect(results.some((r) => r.status === "passed")).toBe(true);
  });

  it("no reporta fondos transparentes ni elementos excluidos", async () => {
    await page.setContent(`
      <body style="background:#FFFFFF; color:#000000;">
        <div style="background:transparent;">
          <p style="color:#400109;">Color institucional</p>
        </div>
        <div class="ignored" style="background:#ABCDEF; color:#FEDCBA;">Excluido</div>
      </body>
    `);

    const ctx = buildContext(page);
    ctx.exclusions = { global: [".ignored"] };

    const results = await rule.run(ctx);
    expect(results.some((r) => r.status === "warning")).toBe(false);
    expect(results.some((r) => r.status === "passed")).toBe(true);
  });
});

