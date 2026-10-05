import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class HorizontalOverflowRule implements AuditRule {
  readonly id = "responsive.horizontal-overflow";
  readonly name = "Desbordamiento Horizontal (Overflow Responsive)";
  readonly category = "responsive";
  readonly description = "Verifica que la página y sus elementos no generen desplazamiento horizontal no deseado fuera del viewport";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport } = context;

    const exclusionSel = buildExclusionSelector(context.exclusions, this.category);

    const evaluation = await page.evaluate((exSel) => {
      const docWidth = document.documentElement.scrollWidth;
      const windowWidth = window.innerWidth;
      const hasOverflow = docWidth > windowWidth + 2; // Margen de 2px para subpixel rendering

      const offendingElements: Array<{
        selector: string;
        right: number;
        width: number;
        tagName: string;
        html: string;
      }> = [];

      if (hasOverflow) {
        const rawElements = Array.from(document.querySelectorAll("body *"));
        const allElements = exSel ? rawElements.filter(el => !el.closest(exSel)) : rawElements;
        for (const el of allElements) {
          const rect = el.getBoundingClientRect();
          // Elementos que se extienden más allá del ancho de la ventana
          if (rect.right > windowWidth + 5 && rect.width > 0 && rect.height > 0) {
            const style = window.getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden") continue;

            let selector = el.tagName.toLowerCase();
            if (el.id) selector = `#${el.id}`;
            else if (el.className && typeof el.className === "string") {
              const first = el.className.trim().split(/\s+/)[0];
              if (first) selector += `.${first}`;
            }

            offendingElements.push({
              selector,
              right: Math.round(rect.right),
              width: Math.round(rect.width),
              tagName: el.tagName.toLowerCase(),
              html: el.outerHTML.substring(0, 150),
            });

            if (offendingElements.length >= 5) break;
          }
        }
      }

      return {
        hasOverflow,
        docWidth,
        windowWidth,
        offendingElements,
      };
    }, exclusionSel);

    if (evaluation.hasOverflow) {
      const screenshotPath = await context.saveScreenshot({
        suffix: "horizontal_overflow",
      });

      const elementDetails = evaluation.offendingElements
        .map((e) => `${e.selector} (ancho: ${e.width}px, posición derecha: ${e.right}px)`)
        .join("; ");

      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "failed",
        severity: "high",
        message: `Se detectó desbordamiento horizontal en viewport ${viewport.name} (${viewport.width}px). El ancho de scroll es de ${evaluation.docWidth}px.`,
        url: target.url,
        viewport: viewport.name,
        selector: evaluation.offendingElements[0]?.selector || "html",
        htmlSnippet: evaluation.offendingElements[0]?.html,
        expected: `scrollWidth <= ${evaluation.windowWidth}px`,
        actual: `scrollWidth = ${evaluation.docWidth}px (exceso: ${evaluation.docWidth - evaluation.windowWidth}px)`,
        wcag: "WCAG 2.2 - 1.4.10 Reflow (Level AA)",
        recommendation: `Ajustar CSS para evitar desbordamiento horizontal: revisar max-width: 100%, overflow-x, y anchos fijos en: ${elementDetails || "elementos contenedores"}.`,
        screenshotPath,
        metadata: {
          docWidth: evaluation.docWidth,
          viewportWidth: evaluation.windowWidth,
          offendingCount: evaluation.offendingElements.length,
        },
        timestamp: new Date().toISOString(),
      });
    } else {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: `Diseño responsivo correcto: el contenido se ajusta adecuadamente a ${viewport.name} (${viewport.width}x${viewport.height}) sin scroll horizontal.`,
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
