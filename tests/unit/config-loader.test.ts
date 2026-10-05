import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { loadConfiguration } from "../../src/core/config-loader.js";

describe("config-loader", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cfg-"));
  afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

  it("usa valores por defecto si el directorio de config está vacío", () => {
    const cfg = loadConfiguration({ configDir: tmp });
    expect(cfg.urls).toEqual([]);
    expect(cfg.viewports.length).toBe(3);
    expect(cfg.images?.maxSize?.default).toBe(300);
    expect(cfg.exclusions.global).toEqual([]);
  });

  it("overrideUrl reemplaza la lista de URLs", () => {
    const cfg = loadConfiguration({ configDir: tmp, overrideUrl: "http://x.test" });
    expect(cfg.urls).toHaveLength(1);
    expect(cfg.urls[0].url).toBe("http://x.test");
  });

  it("normaliza urls y exclusiones desde YAML", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cfg2-"));
    fs.writeFileSync(
      path.join(dir, "urls.yaml"),
      "urls:\n  - http://a.test\n  - url: http://b.test\n    name: B\n    type: hero\n"
    );
    fs.writeFileSync(
      path.join(dir, "exclusions.yaml"),
      "exclusions:\n  global:\n    - .foo\n  images:\n    - .bar\n  typography:\n"
    );
    const cfg = loadConfiguration({ configDir: dir });
    expect(cfg.urls[0]).toEqual({ url: "http://a.test", name: "http://a.test", type: "general" });
    expect(cfg.urls[1]).toEqual({ url: "http://b.test", name: "B", type: "hero" });
    expect(cfg.exclusions.global).toEqual([".foo"]);
    expect(cfg.exclusions.images).toEqual([".bar"]);
    expect(cfg.exclusions.typography).toEqual([]); // null en YAML → []
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("la config real carga las fuentes autorizadas (Carlito, Montserrat, Nunito)", () => {
    const cfg = loadConfiguration();
    const fonts = (cfg.visualIdentity?.fonts?.allowed ?? []).map((f) => f.toLowerCase());
    expect(fonts).toEqual(expect.arrayContaining(["carlito", "montserrat", "nunito"]));
  });

  it("la config real carga las exclusiones globales del exclusions.yaml", () => {
    const cfg = loadConfiguration();
    expect(cfg.exclusions.global).toEqual(
      expect.arrayContaining([".header__top", ".header__mobile", ".footer__bottom"])
    );
    expect(cfg.exclusions.global.length).toBeGreaterThanOrEqual(10);
  });
});
