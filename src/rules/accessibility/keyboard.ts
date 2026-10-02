import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";

export class KeyboardNavigationRule implements AuditRule {
  readonly id = "accessibility.keyboard";
  readonly name = "Navegación y Foco por Teclado";
  readonly category = "accessibility";
  readonly description = "Verifica el orden de foco y ausencia de anti-patrones de tabindex según WCAG 2.1.1 y 2.4.3";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport } = context;

    const evaluation = await page.evaluate(() => {
      const positiveTabindexes: Array<{ selector: string; tabindex: number; html: string }> = [];
      const outlineNoneWithoutFocus: Array<{ selector: string; html: string }> = [];

      // 1. Detectar tabindex > 0
      const elementsWithTabindex = Array.from(document.querySelectorAll("[tabindex]"));
      for (const el of elementsWithTabindex) {
        const ti = parseInt(el.getAttribute("tabindex") || "0", 10);
        if (ti > 0) {
          let selector = el.tagName.toLowerCase();
          if (el.id) selector = `#${el.id}`;
          else if (el.className && typeof el.className === "string") {
            selector += `.${el.className.trim().split(/\s+/)[0]}`;
          }
          positiveTabindexes.push({
            selector,
            tabindex: ti,
            html: el.outerHTML.substring(0, 150),
          });
        }
      }

      // 2. Comprobar interactive elements con outline: none / 0 en foco
      const interactives = Array.from(
        document.querySelectorAll("a[href], button:not([disabled]), input:not([disabled])")
      ).slice(0, 50); // Muestra representativa de los primeros 50 elementos

      for (const el of interactives) {
        const style = window.getComputedStyle(el);
        if (style.display === "none" || style.visibility === "hidden") continue;

        // Comprobamos si tiene outline eliminado globalmente
        if (style.outlineStyle === "none" || parseFloat(style.outlineWidth) === 0) {
          // Si además no tiene box-shadow perceptible, es potencial riesgo de foco invisible
          if (style.boxShadow === "none" && !el.getAttribute("style")?.includes("border")) {
            let selector = el.tagName.toLowerCase();
            if (el.id) selector = `#${el.id}`;
            else if (el.className && typeof el.className === "string") {
              selector += `.${el.className.trim().split(/\s+/)[0]}`;
            }
            outlineNoneWithoutFocus.push({
              selector,
              html: el.outerHTML.substring(0, 150),
            });
            if (outlineNoneWithoutFocus.length >= 5) break; // Limitar para no saturar
          }
        }
      }

      return {
        positiveTabindexes,
        outlineNoneWithoutFocus,
      };
    });

    // Reportar tabindex positivos
    for (const item of evaluation.positiveTabindexes) {
      results.push({
        ruleId: `${this.id}.positive-tabindex`,
        category: this.category,
        name: "Tabindex positivo altera orden natural de navegación",
        status: "warning",
        severity: "medium",
        message: `El elemento posee tabindex="${item.tabindex}", lo cual altera el orden natural del foco por teclado.`,
        url: target.url,
        viewport: viewport.name,
        selector: item.selector,
        htmlSnippet: item.html,
        expected: "tabindex='0' o tabindex='-1'",
        actual: `tabindex="${item.tabindex}"`,
        wcag: "WCAG 2.2 - 2.4.3 Focus Order (Level A)",
        recommendation: "Evitar valores de tabindex mayores a 0. Organizar el orden de foco mediante la estructura natural del DOM.",
        timestamp: new Date().toISOString(),
      });
    }

    // Reportar posible ausencia de foco visible
    for (const item of evaluation.outlineNoneWithoutFocus) {
      results.push({
        ruleId: `${this.id}.focus-visible`,
        category: this.category,
        name: "Posible remoción de indicador visual de foco (outline)",
        status: "warning",
        severity: "low",
        message: "El elemento interactivo tiene outline anulado sin un estilo evidente de foco alternativo.",
        url: target.url,
        viewport: viewport.name,
        selector: item.selector,
        htmlSnippet: item.html,
        expected: "Indicador de foco visible de alto contraste (:focus-visible)",
        actual: "outline: none / 0px",
        wcag: "WCAG 2.2 - 2.4.7 Focus Visible / 2.4.11 Focus Not Obscured",
        recommendation: "Asegurar que los elementos interactivos muestren un anillo de foco visible al ser navegados con teclado (:focus-visible).",
        timestamp: new Date().toISOString(),
      });
    }

    if (results.length === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: "No se detectaron alteraciones perjudiciales en el orden de foco por teclado ni remociones críticas de outline.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
