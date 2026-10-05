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

    const sampleColors = await page.evaluate((exSel) => {
      const allElements = Array.from(
        document.querySelectorAll("header, nav, button, h1, h2, h3, a.btn, footer, main")
      );
      const elements = exSel ? allElements.filter(el => !el.closest(exSel)) : allElements;
      
      const samples: Array<{
        selector: string;
        color: string;
        backgroundColor: string;
      }> = [];

      for (const el of elements) {
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;

        let selector = el.tagName.toLowerCase();
        if (el.id) selector = `#${el.id}`;
        else if (el.className && typeof el.className === "string") {
          const first = el.className.trim().split(/\s+/)[0];
          if (first) selector += `.${first}`;
        }

        samples.push({
          selector,
          color: style.color,
          backgroundColor: style.backgroundColor,
        });

        if (samples.length >= 25) break;
      }

      return samples;
    }, exclusionSel);

    let deviationsCount = 0;
    for (const sample of sampleColors) {
      const textColorHex = parseHexColor(sample.color);
      const bgHex = parseHexColor(sample.backgroundColor);

      // Si el color de texto es visible y no está en la paleta autorizada
      if (textColorHex && !allowedHexes.has(textColorHex)) {
        deviationsCount++;
        if (deviationsCount <= 3) {
          results.push({
            ruleId: `${this.id}.text-color-deviation`,
            category: this.category,
            name: "Color de texto fuera de la paleta institucional",
            status: "warning",
            severity: "low",
            message: `El elemento (${sample.selector}) utiliza el color de texto ${textColorHex}, que no está registrado en la paleta autorizada.`,
            url: target.url,
            viewport: viewport.name,
            selector: sample.selector,
            expected: `Colores de paleta: ${Array.from(allowedHexes).slice(0, 5).join(", ")}...`,
            actual: textColorHex,
            recommendation: "Revisar si este color corresponde a una variante de marca aprobada o reemplazarlo por el token institucional correspondiente.",
            metadata: { detectedHex: textColorHex },
            timestamp: new Date().toISOString(),
          });
        }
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
