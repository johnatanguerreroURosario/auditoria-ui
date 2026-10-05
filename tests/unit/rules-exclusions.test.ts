import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FontFamilyRule } from "../../src/rules/typography/font-family.js";
import { ImageSizeRule } from "../../src/rules/images/image-size.js";
import { buildContext } from "../helpers/context.js";

/**
 * Verifica que las exclusiones se apliquen a TODA la descendencia del
 * contenedor omitido (no solo a hijos directos) y que las fuentes
 * autorizadas (Carlito, Montserrat, Nunito) pasen la validación.
 */
describe("Reglas: exclusiones y fuentes autorizadas", () => {
  let browser: Browser;
  let page: Page;

  beforeAll(async () => {
    browser = await chromium.launch({ headless: true });
    page = await browser.newPage();
  });
  afterAll(async () => {
    await browser.close();
  });

  describe("FontFamilyRule", () => {
    const rule = new FontFamilyRule();

    it.each(["Nunito", "Montserrat", "Carlito"])("aprueba la fuente autorizada %s", async (font) => {
      await page.setContent(`<body style="font-family:'${font}', sans-serif"><h1>Hola</h1></body>`);
      const results = await rule.run(buildContext(page));
      expect(results.some((r) => r.ruleId.endsWith("unapproved-font"))).toBe(false);
      expect(results.some((r) => r.status === "passed")).toBe(true);
    });

    it("advierte con una fuente no autorizada", async () => {
      await page.setContent(`<body style="font-family:'Comic Sans MS', cursive"><h1>Hola</h1></body>`);
      const results = await rule.run(buildContext(page));
      const warn = results.find((r) => r.ruleId.endsWith("unapproved-font"));
      expect(warn).toBeDefined();
      expect(warn?.status).toBe("warning");
      expect(warn?.expected?.toLowerCase()).toContain("nunito");
    });

    it("ignora elementos dentro de un contenedor excluido (descendiente profundo)", async () => {
      await page.setContent(`
        <body style="font-family:Nunito, sans-serif">
          <div class="header__mobile"><div><nav><a href="/x" style="font-family:'Comic Sans MS'">Link</a></nav></div></div>
          <h1>Título</h1>
        </body>`);
      const results = await rule.run(
        buildContext(page, { exclusions: { global: [".header__mobile"] } })
      );
      expect(results.some((r) => r.ruleId.endsWith("unapproved-font"))).toBe(false);
    });

    it("sin la exclusión, el mismo HTML sí genera advertencia", async () => {
      await page.setContent(`
        <body style="font-family:Nunito, sans-serif">
          <div class="header__mobile"><div><nav><a href="/x" style="font-family:'Comic Sans MS'">Link</a></nav></div></div>
        </body>`);
      const results = await rule.run(buildContext(page));
      expect(results.some((r) => r.ruleId.endsWith("unapproved-font"))).toBe(true);
    });
  });

  describe("ImageSizeRule", () => {
    const rule = new ImageSizeRule();
    const url = "https://example.com/logo.svg";
    const html = `
      <body>
        <div class="header__mobile"><div class="x"><a><img class="logo__image" src="${url}" alt="logo"></a></div></div>
      </body>`;

    it("omite imágenes anidadas en un contenedor excluido", async () => {
      await page.setContent(html);
      const results = await rule.run(
        buildContext(page, { images: { [url]: 17 * 1024 }, exclusions: { global: [".header__mobile"] } })
      );
      expect(results.some((r) => r.selector === "img.logo__image")).toBe(false);
    });

    it("sin exclusión la imagen sí se evalúa", async () => {
      await page.setContent(html);
      const results = await rule.run(buildContext(page, { images: { [url]: 17 * 1024 } }));
      expect(results.some((r) => r.selector === "img.logo__image" && r.status === "passed")).toBe(true);
    });

    it("usa límite hero (500 KB) dentro de <header> y estándar (300 KB) fuera", async () => {
      const heroUrl = "https://example.com/hero.png";
      const stdUrl = "https://example.com/std.png";
      await page.setContent(
        `<body><header><img id="h" src="${heroUrl}"></header><main><img id="s" src="${stdUrl}"></main></body>`
      );
      const results = await rule.run(
        buildContext(page, { images: { [heroUrl]: 400 * 1024, [stdUrl]: 400 * 1024 } })
      );
      const hero = results.find((r) => r.selector === "#h");
      const std = results.find((r) => r.selector === "#s");
      expect(hero?.status).toBe("passed"); // 400 <= 500
      expect(std?.status).toBe("failed"); // 400 > 300
    });
  });
});
