import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";

export class VisualIdentityFontsRule implements AuditRule {
  readonly id = "visualIdentity.fonts";
  readonly name = "Consistencia de Fuentes Institucionales";
  readonly category = "visualIdentity";
  readonly description = "Verifica que los encabezados y bloques institucionales mantengan la coherencia tipográfica de la marca";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport, config } = context;

    const allowedFonts = (config.visualIdentity?.fonts?.allowed || []).map((f) =>
      f.toLowerCase().replace(/['"]/g, "").trim()
    );

    if (allowedFonts.length === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "not-applicable",
        severity: "info",
        message: "No se definieron fuentes permitidas en visual-identity.yaml.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
      return results;
    }

    const headerFonts = await page.evaluate(() => {
      const headers = Array.from(document.querySelectorAll("h1, h2, h3, header"));
      return headers.map((h) => ({
        tag: h.tagName.toLowerCase(),
        fontFamily: window.getComputedStyle(h).fontFamily,
      }));
    });

    let detectedInconsistency = false;
    for (const h of headerFonts) {
      const declared = h.fontFamily.toLowerCase();
      const matches = allowedFonts.some((f) => declared.includes(f));
      if (!matches) {
        detectedInconsistency = true;
        results.push({
          ruleId: `${this.id}.brand-font-mismatch`,
          category: this.category,
          name: `Fuente de encabezado <${h.tag}> no alineada con la marca`,
          status: "warning",
          severity: "low",
          message: `El encabezado utiliza "${h.fontFamily}", el cual no contiene ninguna de las fuentes aprobadas de marca.`,
          url: target.url,
          viewport: viewport.name,
          expected: `Fuentes aprobadas: ${allowedFonts.join(", ")}`,
          actual: h.fontFamily,
          recommendation: "Configurar la variable CSS o regla tipográfica institucional en los encabezados principales.",
          timestamp: new Date().toISOString(),
        });
        break; // Un reporte representativo
      }
    }

    if (!detectedInconsistency) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: "Las tipografías de los elementos de cabecera y encabezados respetan las directrices de marca.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
