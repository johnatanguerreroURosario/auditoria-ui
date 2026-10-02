import type { Page } from "playwright";
import type { ExclusionsConfig } from "../models/config.js";

/**
 * Construye un selector CSS compuesto que coincide con TODOS los elementos
 * que deben excluirse dado un conjunto de exclusiones globales + por categoría.
 *
 * Retorna `null` si no hay exclusiones aplicables (las reglas deben tratar
 * `null` como "sin exclusiones").
 *
 * @example
 *   const sel = buildExclusionSelector(exclusions, "typography");
 *   // → ".header__top, .footer__bottom, .legal-disclaimer"
 */
export function buildExclusionSelector(
  exclusions: ExclusionsConfig,
  category?: string
): string | null {
  const selectors = new Set<string>();

  // Siempre aplican las exclusiones globales
  for (const s of exclusions.global ?? []) {
    if (s.trim()) selectors.add(s.trim());
  }

  // Luego las específicas de la categoría (si se indica)
  if (category && exclusions[category]) {
    for (const s of exclusions[category] ?? []) {
      if (s.trim()) selectors.add(s.trim());
    }
  }

  return selectors.size > 0 ? Array.from(selectors).join(", ") : null;
}

/**
 * Dado un selector de elemento objetivo, devuelve `true` si ese elemento
 * está cubierto por alguna de las exclusiones configuradas.
 *
 * Útil cuando las reglas ya obtuvieron el `selector` del elemento y quieren
 * saber si deben ignorarlo antes de registrar el resultado.
 *
 * @example
 *   if (isSelectorExcluded(".header__top a", exclusions, "accessibility")) {
 *     return; // omitir este hallazgo
 *   }
 */
export function isSelectorExcluded(
  targetSelector: string,
  exclusions: ExclusionsConfig,
  category?: string
): boolean {
  const combined = [
    ...(exclusions.global ?? []),
    ...(category ? (exclusions[category] ?? []) : []),
  ];

  return combined.some((excl) => {
    const t = excl.trim();
    if (!t) return false;
    // Comprobación simple: el selector del elemento contiene la exclusión
    return targetSelector.includes(t) || targetSelector === t;
  });
}

/**
 * Filtra una lista de selectores de elementos contra las exclusiones.
 * Retorna únicamente los selectores que NO están excluidos.
 */
export function filterExcludedSelectors(
  selectors: string[],
  exclusions: ExclusionsConfig,
  category?: string
): string[] {
  return selectors.filter((s) => !isSelectorExcluded(s, exclusions, category));
}

/**
 * En Playwright: devuelve todos los elementos que coinciden con `targetSelector`
 * EXCEPTO los que están cubiertos por las exclusiones configuradas.
 *
 * Usa `:not()` para filtrar en una sola query de DOM, minimizando round-trips.
 *
 * @example
 *   const elements = await queryWithExclusions(
 *     page, "a[href]", exclusions, "interaction"
 *   );
 */
export async function queryWithExclusions(
  page: Page,
  targetSelector: string,
  exclusions: ExclusionsConfig,
  category?: string
) {
  const exclusionSel = buildExclusionSelector(exclusions, category);

  if (!exclusionSel) {
    // Sin exclusiones: consulta directa
    return page.locator(targetSelector).all();
  }

  // Construir selector compuesto con :not() para cada exclusión
  const notParts = [
    ...(exclusions.global ?? []),
    ...(category ? (exclusions[category] ?? []) : []),
  ]
    .filter((s) => s.trim())
    .map((s) => `:not(${s.trim()}):not(${s.trim()} *)`)
    .join("");

  const fullSelector = `${targetSelector}${notParts}`;

  try {
    return page.locator(fullSelector).all();
  } catch {
    // Fallback: si el selector compuesto falla, retornar sin filtrar
    return page.locator(targetSelector).all();
  }
}

/**
 * Devuelve un string legible para los logs que lista las exclusiones activas.
 */
export function describeExclusions(exclusions: ExclusionsConfig, category?: string): string {
  const active = [
    ...(exclusions.global ?? []),
    ...(category ? (exclusions[category] ?? []) : []),
  ].filter((s) => s.trim());

  if (active.length === 0) return "(ninguna)";
  return active.join(", ");
}
