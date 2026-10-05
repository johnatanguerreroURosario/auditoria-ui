import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class FontFamilyRule implements AuditRule {
  readonly id = "typography.font-family";
  readonly name = "Familias Tipográficas Autorizadas";
  readonly category = "typography";
  readonly description = "Verifica que los elementos clave utilicen únicamente fuentes tipográficas autorizadas en la identidad visual";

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
        message: "No se definieron fuentes permitidas en la configuración de identidad visual.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
      return results;
    }

    const exclusionSel = buildExclusionSelector(context.exclusions, this.category);

    const evaluation = await page.evaluate((exSel) => {
      // Elementos mínimos requeridos: body, headings, botones, enlaces, navegación
      const targetSelectors = [
        "body",
        "h1, h2, h3, h4, h5, h6",
        "button, [role='button']",
        "a[href]",
        "nav, [role='navigation']",
      ];

      const allElements = Array.from(document.querySelectorAll(targetSelectors.join(", ")));
      const elements = exSel ? allElements.filter(el => !el.closest(exSel)) : allElements;
      
      const checked: Array<{
        selector: string;
        fontFamily: string;
        tagName: string;
        textSnippet: string;
      }> = [];

      for (const el of elements) {
        const text = (el.textContent || "").trim();
        if (!text && el.tagName !== "BODY") continue;

        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;

        let selector = el.tagName.toLowerCase();
        if (el.id) selector = `#${el.id}`;
        else if (el.className && typeof el.className === "string") {
          const firstClass = el.className.trim().split(/\s+/)[0];
          if (firstClass) selector += `.${firstClass}`;
        }

        checked.push({
          selector,
          fontFamily: style.fontFamily,
          tagName: el.tagName.toLowerCase(),
          textSnippet: text.substring(0, 30),
        });

        if (checked.length >= 60) break; // Límite para evitar procesar miles de nodos
      }

      return checked;
    }, exclusionSel);

    const unapprovedFound = new Map<string, { selector: string; font: string; sample: string }>();

    for (const item of evaluation) {
      // Separar font-family en fuentes individuales (e.g. "Roboto, Arial, sans-serif")
      const declaredFonts = item.fontFamily
        .split(",")
        .map((f) => f.replace(/['"]/g, "").trim().toLowerCase());

      // Verificar si la fuente primaria coincide con alguna de las autorizadas
      const primaryFont = declaredFonts[0] || "";
      const isAllowed = allowedFonts.some(
        (allowed) =>
          primaryFont.includes(allowed) ||
          allowed.includes(primaryFont) ||
          (primaryFont.includes("sans-serif") && allowed.includes("sans-serif")) ||
          (primaryFont.includes("system-ui") && allowed.includes("system-ui"))
      );

      if (!isAllowed && primaryFont) {
        if (!unapprovedFound.has(primaryFont)) {
          unapprovedFound.set(primaryFont, {
            selector: item.selector,
            font: item.fontFamily,
            sample: item.textSnippet,
          });
        }
      }
    }

    if (unapprovedFound.size > 0) {
      for (const [fontName, info] of unapprovedFound.entries()) {
        results.push({
          ruleId: `${this.id}.unapproved-font`,
          category: this.category,
          name: `Fuente tipográfica no autorizada detectada: "${fontName}"`,
          status: "warning",
          severity: "medium",
          message: `El elemento utiliza la familia "${info.font}", que no figura en la lista de fuentes autorizadas.`,
          url: target.url,
          viewport: viewport.name,
          selector: info.selector,
          expected: `Fuentes autorizadas: ${allowedFonts.join(", ")}`,
          actual: info.font,
          recommendation: `Alinear la tipografía del componente con la identidad visual corporativa (${allowedFonts.join(", ")}).`,
          metadata: { sampleText: info.sample },
          timestamp: new Date().toISOString(),
        });
      }
    } else {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: `Todas las fuentes evaluadas pertenecen a la identidad visual autorizada (${allowedFonts.join(", ")}).`,
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
