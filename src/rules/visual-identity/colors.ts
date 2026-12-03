import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { parseHexColor } from "../../utils/formatters.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class VisualIdentityColorsRule implements AuditRule {
  readonly id = "visualIdentity.colors";
  readonly name = "Alineación de Colores con Identidad Visual";
  readonly category = "visualIdentity";
  readonly description = "Verifica que los colores dominantes de texto y fondos armonicen con la paleta institucional configurada";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport, config } = context;

    const brandColors = config.visualIdentity?.colors;
    if (!brandColors) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "not-applicable",
        severity: "info",
        message: "No se definió paleta de colores en visual-identity.yaml.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
      return results;
    }

    // Unificar todos los colores válidos configurados a minúsculas
    const allowedHexes = new Set<string>();
    Object.values(brandColors).forEach((palette) => {
      if (Array.isArray(palette)) {
        palette.forEach((c) => {
          const parsed = parseHexColor(c);
          if (parsed) allowedHexes.add(parsed.toUpperCase());
        });
      }
    });

    // Agregar blanco y negro estándar si no estuvieran
    allowedHexes.add("#FFFFFF");
    allowedHexes.add("#000000");

    const exclusionSel = buildExclusionSelector(context.exclusions, this.category);

    const collected = await page.evaluate((exSel) => {
      const targetSelectors =
        "body, header, nav, main, section, article, aside, footer, div, h1, h2, h3, h4, h5, h6, p, a, span, li, button, label, strong, em, blockquote, [role='button']";
      const allElements = Array.from(document.querySelectorAll(targetSelectors));
      const elements = exSel ? allElements.filter((el) => !el.closest(exSel)) : allElements;

      const textColors = new Map<string, { selector: string; count: number; sample: string }>();
      const bgColors = new Map<string, { selector: string; count: number; sample: string }>();

      for (const el of elements) {
        const style = window.getComputedStyle(el);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          parseFloat(style.opacity) === 0
        ) {
          continue;
        }

        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;

        let selector = el.tagName.toLowerCase();
        if (el.id) selector = `#${el.id}`;
        else if (el.className && typeof el.className === "string") {
          const first = el.className.trim().split(/\s+/)[0];
          if (first) selector += `.${first}`;
        }

        const sampleText = (el.textContent || "").trim().substring(0, 40);

        const hasDirectText = Array.from(el.childNodes).some(
          (n) => n.nodeType === Node.TEXT_NODE && (n.textContent || "").trim().length > 0
        );

        const textColor = style.color;
        const textTransparent =
          !textColor ||
          textColor === "transparent" ||
          (() => {
            const m = textColor.match(/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)/i);
            if (m && parseFloat(m[1]) === 0) return true;
            const mSpace = textColor.match(/rgba?\([^/]+\/\s*([0-9.]+)%?\s*\)/i);
            return Boolean(mSpace && parseFloat(mSpace[1]) === 0);
          })();

        if (hasDirectText && !textTransparent) {
          const existing = textColors.get(textColor);
          if (existing) {
            existing.count++;
          } else {
            textColors.set(textColor, { selector, count: 1, sample: sampleText });
          }
        }

        const bgColor = style.backgroundColor;
        const bgTransparent =
          !bgColor ||
          bgColor === "transparent" ||
          (() => {
            const m = bgColor.match(/rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)/i);
            if (m && parseFloat(m[1]) === 0) return true;
            const mSpace = bgColor.match(/rgba?\([^/]+\/\s*([0-9.]+)%?\s*\)/i);
            return Boolean(mSpace && parseFloat(mSpace[1]) === 0);
          })();

        if (!bgTransparent) {
          const existing = bgColors.get(bgColor);
          if (existing) {
            existing.count++;
          } else {
            bgColors.set(bgColor, { selector, count: 1, sample: sampleText });
          }
        }
      }

      return {
        textColors: Array.from(textColors.entries()).map(([color, info]) => ({ color, ...info })),
        bgColors: Array.from(bgColors.entries()).map(([color, info]) => ({ color, ...info })),
      };
    }, exclusionSel);

    const expectedPaletteStr = `Colores de paleta: ${Array.from(allowedHexes).join(", ")}`;
    const reportedTextHexes = new Set<string>();
    const reportedBgHexes = new Set<string>();
    let deviationsCount = 0;

    for (const item of collected.textColors) {
      const hex = parseHexColor(item.color);
      if (hex && !allowedHexes.has(hex) && !reportedTextHexes.has(hex)) {
        reportedTextHexes.add(hex);
        deviationsCount++;
        results.push({
          ruleId: `${this.id}.text-color-deviation`,
          category: this.category,
          name: `Color de texto fuera de la paleta institucional: ${hex}`,
          status: "warning",
          severity: "low",
          message: `Se detectó el color de texto ${hex} (${item.color}) en ${item.count} elemento(s) (ej. ${item.selector}), que no está registrado en la paleta autorizada.`,
          url: target.url,
          viewport: viewport.name,
          selector: item.selector,
          expected: expectedPaletteStr,
          actual: hex,
          recommendation:
            "Revisar si este color corresponde a una variante de marca aprobada (o agregarlo en colores adicionales) o reemplazarlo por el token institucional correspondiente.",
          metadata: { detectedHex: hex, rawColor: item.color, count: item.count, sampleText: item.sample },
          timestamp: new Date().toISOString(),
        });
      }
    }

    for (const item of collected.bgColors) {
      const hex = parseHexColor(item.color);
      if (hex && !allowedHexes.has(hex) && !reportedBgHexes.has(hex)) {
        reportedBgHexes.add(hex);
        deviationsCount++;
        results.push({
          ruleId: `${this.id}.bg-color-deviation`,
          category: this.category,
          name: `Color de fondo fuera de la paleta institucional: ${hex}`,
          status: "warning",
          severity: "low",
          message: `Se detectó el color de fondo ${hex} (${item.color}) en ${item.count} elemento(s) (ej. ${item.selector}), que no está registrado en la paleta autorizada.`,
          url: target.url,
          viewport: viewport.name,
          selector: item.selector,
          expected: expectedPaletteStr,
          actual: hex,
          recommendation:
            "Revisar si este color de fondo corresponde a una variante de marca aprobada (o agregarlo en colores adicionales) o reemplazarlo por el token institucional correspondiente.",
          metadata: { detectedHex: hex, rawColor: item.color, count: item.count, sampleText: item.sample },
          timestamp: new Date().toISOString(),
        });
      }
    }

    if (deviationsCount === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: "Los colores de los elementos analizados coinciden con la paleta de identidad visual definida.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
