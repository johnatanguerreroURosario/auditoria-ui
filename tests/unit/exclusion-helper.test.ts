import { describe, expect, it } from "vitest";
import {
  buildExclusionSelector,
  describeExclusions,
  filterExcludedSelectors,
  isSelectorExcluded,
} from "../../src/core/exclusion-helper.js";

describe("exclusion-helper", () => {
  const ex = {
    global: [".header__top", " .footer__bottom ", ""],
    images: [".hero-bg"],
    typography: [".legal"],
  };

  it("buildExclusionSelector combina globales y de categoría, sin vacíos ni duplicados", () => {
    expect(buildExclusionSelector(ex, "images")).toBe(".header__top, .footer__bottom, .hero-bg");
    expect(buildExclusionSelector(ex)).toBe(".header__top, .footer__bottom");
  });

  it("buildExclusionSelector retorna null sin exclusiones", () => {
    expect(buildExclusionSelector({ global: [] }, "images")).toBeNull();
  });

  it("no mezcla exclusiones de otras categorías", () => {
    expect(buildExclusionSelector(ex, "typography")).not.toContain(".hero-bg");
  });

  it("isSelectorExcluded detecta coincidencias globales y por categoría", () => {
    expect(isSelectorExcluded(".header__top a", ex, "images")).toBe(true);
    expect(isSelectorExcluded(".hero-bg", ex, "images")).toBe(true);
    expect(isSelectorExcluded(".hero-bg", ex, "typography")).toBe(false);
    expect(isSelectorExcluded(".main p", ex, "images")).toBe(false);
  });

  it("filterExcludedSelectors deja solo los no excluidos", () => {
    expect(filterExcludedSelectors([".header__top a", ".main p"], ex)).toEqual([".main p"]);
  });

  it("describeExclusions es legible", () => {
    expect(describeExclusions({ global: [] })).toBe("(ninguna)");
    expect(describeExclusions(ex, "images")).toContain(".hero-bg");
  });
});
