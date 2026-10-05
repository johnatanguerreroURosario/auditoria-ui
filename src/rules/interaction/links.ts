import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class LinkIntegrityRule implements AuditRule {
  readonly id = "interaction.links";
  readonly name = "Integridad y Accesibilidad de Enlaces";
  readonly category = "interaction";
  readonly description = "Verifica que los enlaces posean texto accesible representativo, destinos válidos y ausencia de href='#'";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport } = context;

    const exclusionSel = buildExclusionSelector(context.exclusions, this.category);

    const linksData = await page.evaluate((exSel) => {
      const allLinks = Array.from(document.querySelectorAll("a"));
      const links = exSel ? allLinks.filter(el => !el.closest(exSel)) : allLinks;
      return links.map((a) => {
        const text = (a.textContent || "").trim();
        const ariaLabel = a.getAttribute("aria-label") || "";
        const ariaLabelledby = a.getAttribute("aria-labelledby") || "";
        const title = a.getAttribute("title") || "";
        const href = a.getAttribute("href");
        const hasImgWithAlt = Array.from(a.querySelectorAll("img")).some((img) => Boolean(img.getAttribute("alt")));
        const accessibleName = text || ariaLabel || title || (hasImgWithAlt ? "[Imagen con alt]" : "");

        let selector = "a";
        if (a.id) selector = `#${a.id}`;
        else if (a.className && typeof a.className === "string") {
          const first = a.className.trim().split(/\s+/)[0];
          if (first) selector = `a.${first}`;
        }

        const isVisible = a.offsetParent !== null || window.getComputedStyle(a).display !== "none";

        return {
          href,
          accessibleName,
          selector,
          isVisible,
          html: a.outerHTML.substring(0, 150),
        };
      });
    }, exclusionSel);

    if (linksData.length === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "not-applicable",
        severity: "info",
        message: "No se encontraron enlaces en la página.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
      return results;
    }

    let emptyNameCount = 0;
    let placeholderHrefCount = 0;

    for (const link of linksData) {
      // 1. Enlace visible sin nombre accesible
      if (link.isVisible && !link.accessibleName) {
        emptyNameCount++;
        if (emptyNameCount <= 5) {
          results.push({
            ruleId: `${this.id}.missing-accessible-name`,
            category: this.category,
            name: "Enlace sin texto o nombre accesible",
            status: "failed",
            severity: "high",
            message: "El enlace no contiene texto perceptible, aria-label ni una imagen con texto alternativo.",
            url: target.url,
            viewport: viewport.name,
            selector: link.selector,
            htmlSnippet: link.html,
            expected: "Texto descriptivo o aria-label que identifique el destino",
            actual: "Nombre accesible vacío",
            wcag: "WCAG 2.2 - 2.4.4 Link Purpose (In Context) / 4.1.2 Name, Role, Value",
            recommendation: "Agregar texto visible descriptivo al enlace o un atributo aria-label indicando el destino.",
            timestamp: new Date().toISOString(),
          });
        }
      }

      // 2. Enlace con href="#" o javascript:void(0)
      if (link.href === "#" || link.href === "javascript:void(0)" || link.href === "javascript:;") {
        placeholderHrefCount++;
        if (placeholderHrefCount <= 5) {
          results.push({
            ruleId: `${this.id}.placeholder-href`,
            category: this.category,
            name: "Enlace con href vacío o simulando botón (href='#')",
            status: "warning",
            severity: "medium",
            message: `El elemento <a> utiliza href="${link.href}". Si ejecuta una acción de script en vez de navegar, debe ser un <button>.`,
            url: target.url,
            viewport: viewport.name,
            selector: link.selector,
            htmlSnippet: link.html,
            expected: "URL de navegación válida o elemento <button> para acciones interactivas",
            actual: `href="${link.href}"`,
            wcag: "WCAG 2.2 - 4.1.2 Name, Role, Value",
            recommendation: "Si el elemento realiza una acción, reemplazarlo por un <button type='button'>. Si navega, asignar la URL correspondiente.",
            timestamp: new Date().toISOString(),
          });
        }
      }
    }

    if (emptyNameCount === 0 && placeholderHrefCount === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: `Todos los enlaces evaluados (${linksData.length} enlaces) poseen texto accesible y URLs válidas.`,
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
