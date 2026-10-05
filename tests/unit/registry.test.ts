import { describe, expect, it } from "vitest";
import { RuleRegistry } from "../../src/core/registry.js";
import { getAllStandardRules } from "../../src/rules/index.js";
import { loadConfiguration } from "../../src/core/config-loader.js";

describe("RuleRegistry", () => {
  const rules = getAllStandardRules();

  it("todas las reglas tienen id único, nombre y categoría", () => {
    const ids = rules.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const r of rules) {
      expect(r.name).toBeTruthy();
      expect(r.category).toBeTruthy();
    }
  });

  it("filtra por categoría", () => {
    const reg = new RuleRegistry();
    reg.registerMany(rules);
    const cfg = loadConfiguration();
    const active = reg.getActiveRules(cfg, "images");
    expect(active.length).toBeGreaterThan(0);
    expect(active.every((r) => r.category === "images")).toBe(true);
  });

  it("respeta los toggles de rules en la config", () => {
    const reg = new RuleRegistry();
    reg.registerMany(rules);
    const cfg = loadConfiguration();
    cfg.rules = { ...cfg.rules, images: { maxSize: false, format: true } };
    const ids = reg.getActiveRules(cfg, "images").map((r) => r.id);
    expect(ids).not.toContain("images.max-size");
    expect(ids).toContain("images.format");
  });
});
