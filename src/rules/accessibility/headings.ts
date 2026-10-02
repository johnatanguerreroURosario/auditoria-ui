import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";

export class HeadingHierarchyRule implements AuditRule {
  readonly id = "accessibility.headings";
  readonly name = "Jerarquía y Estructura de Encabezados (H1-H6)";
  readonly category = "accessibility";
  readonly description = "Verifica la presencia de H1, ausencia de saltos de nivel y encabezados no vacíos";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport, config } = context;

    const headings = await page.evaluate(() => {
      const elements = Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6"));
      return elements.map((el) => {
        const level = parseInt(el.tagName.substring(1), 10);
        const text = (el.textContent || "").trim();
        let selector = el.tagName.toLowerCase();
        if (el.id) selector = `#${el.id}`;
        else if (el.className && typeof el.className === "string") {
          const firstClass = el.className.trim().split(/\s+/)[0];
          if (firstClass) selector += `.${firstClass}`;
        }

        return {
          tagName: el.tagName.toLowerCase(),
          level,
          text,
          selector,
          html: el.outerHTML.substring(0, 150),
        };
      });
    });

    const h1Count = headings.filter((h) => h.level === 1).length;

    // 1. Validar presencia de H1
    if (h1Count === 0) {
      results.push({
        ruleId: `${this.id}.missing-h1`,
        category: this.category,
        name: "Ausencia de encabezado principal H1",
        status: "failed",
        severity: "high",
        message: "La página no contiene ningún encabezado principal <h1>.",
        url: target.url,
        viewport: viewport.name,
        expected: "Exactamente un <h1> que describa el propósito principal de la página",
        actual: "0 encabezados H1 encontrados",
        wcag: "WCAG 2.2 - 1.3.1 Info and Relationships / 2.4.6 Headings and Labels",
        recommendation: "Incluir un encabezado <h1> representativo del contenido principal de la página.",
        timestamp: new Date().toISOString(),
      });
    }

    // 2. Validar múltiples H1 (configurable)
    const allowMultipleH1 = config.headings?.allowMultipleH1 ?? false;
    if (h1Count > 1 && !allowMultipleH1) {
      results.push({
        ruleId: `${this.id}.multiple-h1`,
        category: this.category,
        name: "Múltiples encabezados H1 en la página",
        status: "warning",
        severity: "medium",
        message: `Se encontraron ${h1Count} encabezados <h1> en la página y la política no permite múltiples H1.`,
        url: target.url,
        viewport: viewport.name,
        expected: "1 encabezado <h1> principal",
        actual: `${h1Count} encabezados <h1>`,
        wcag: "WCAG 2.2 - 1.3.1 Info and Relationships",
        recommendation: "Estructurar la página con un único <h1> y subordinar las secciones con <h2>.",
        timestamp: new Date().toISOString(),
      });
    }

    // 3. Validar encabezados vacíos y saltos de nivel
    let previousLevel = 0;
    for (const heading of headings) {
      // Encabezado vacío
      if (!heading.text) {
        results.push({
          ruleId: `${this.id}.empty-heading`,
          category: this.category,
          name: "Encabezado vacío sin contenido textual",
          status: "failed",
          severity: "medium",
          message: `El elemento <${heading.tagName}> está vacío o contiene solo espacios en blanco.`,
          url: target.url,
          viewport: viewport.name,
          selector: heading.selector,
          htmlSnippet: heading.html,
          expected: "Encabezado con texto accesible representativo",
          actual: "Contenido vacío",
          wcag: "WCAG 2.2 - 2.4.6 Headings and Labels",
          recommendation: "Asignar un texto significativo al encabezado o remover la etiqueta si es solo decorativa.",
          timestamp: new Date().toISOString(),
        });
        continue;
      }

      // Salto incorrecto de nivel (ejemplo: de H1 a H3 sin H2 intermedio)
      if (previousLevel > 0 && heading.level > previousLevel + 1) {
        results.push({
          ruleId: `${this.id}.skipped-level`,
          category: this.category,
          name: "Salto incorrecto en la jerarquía de encabezados",
          status: "failed",
          severity: "medium",
          message: `Se detectó un salto de nivel jerárquico: de <h${previousLevel}> a <h${heading.level}> omitiendo <h${previousLevel + 1}>.`,
          url: target.url,
          viewport: viewport.name,
          selector: heading.selector,
          htmlSnippet: heading.html,
          expected: `<h${previousLevel + 1}> después de <h${previousLevel}>`,
          actual: `<h${heading.level}> ("${heading.text.substring(0, 40)}")`,
          wcag: "WCAG 2.2 - 1.3.1 Info and Relationships (Level A)",
          recommendation: `Ajustar el nivel del encabezado a <h${previousLevel + 1}> para mantener una jerarquía semántica ordenada.`,
          timestamp: new Date().toISOString(),
        });
      }

      previousLevel = heading.level;
    }

    // Si todo estuvo correcto
    if (results.length === 0 && headings.length > 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: `Jerarquía de encabezados semánticamente correcta (${headings.length} encabezados evaluados).`,
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
