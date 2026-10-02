import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";

export class AltTextRule implements AuditRule {
  readonly id = "accessibility.alt-text";
  readonly name = "Texto Alternativo en Imágenes";
  readonly category = "accessibility";
  readonly description = "Verifica que todas las imágenes posean atributo alt adecuado según WCAG 1.1.1";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport } = context;

    const imgData = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll("img"));
      return imgs.map((img) => {
        const hasAlt = img.hasAttribute("alt");
        const altValue = img.getAttribute("alt");
        const role = img.getAttribute("role");
        const ariaHidden = img.getAttribute("aria-hidden") === "true";
        const ariaLabel = img.getAttribute("aria-label");
        const ariaLabelledby = img.getAttribute("aria-labelledby");
        const src = img.getAttribute("src") || "";

        // Generar selector CSS representativo
        let selector = "img";
        if (img.id) selector = `#${img.id}`;
        else if (img.className && typeof img.className === "string") {
          const firstClass = img.className.trim().split(/\s+/)[0];
          if (firstClass) selector = `img.${firstClass}`;
        }

        return {
          hasAlt,
          altValue,
          role,
          ariaHidden,
          ariaLabel,
          ariaLabelledby,
          src,
          selector,
          html: img.outerHTML.substring(0, 200),
          width: img.naturalWidth || img.clientWidth,
          height: img.naturalHeight || img.clientHeight,
        };
      });
    });

    if (imgData.length === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "not-applicable",
        severity: "info",
        message: "No se encontraron etiquetas <img> en la página.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
      return results;
    }

    for (const img of imgData) {
      const isDecorative =
        img.altValue === "" ||
        img.role === "presentation" ||
        img.role === "none" ||
        img.ariaHidden === true;

      // 1. Falta total de atributo alt y sin atributos accesibles
      if (!img.hasAlt && !img.ariaLabel && !img.ariaLabelledby) {
        const screenshotPath = await context.saveScreenshot({
          elementSelector: img.selector,
          suffix: "missing_alt",
        });

        results.push({
          ruleId: this.id,
          category: this.category,
          name: this.name,
          status: "failed",
          severity: "high",
          message: "La imagen no tiene el atributo 'alt' definido.",
          url: target.url,
          viewport: viewport.name,
          selector: img.selector,
          htmlSnippet: img.html,
          expected: "Atributo alt presente (con descripción o alt='' si es decorativa)",
          actual: "Atributo alt ausente",
          wcag: "WCAG 2.2 - 1.1.1 Non-text Content (Level A)",
          recommendation: "Agregar el atributo alt describiendo la función o contenido de la imagen. Si es decorativa, utilizar alt=''.",
          screenshotPath,
          metadata: { src: img.src },
          timestamp: new Date().toISOString(),
        });
        continue;
      }

      // 2. Alt excesivamente largo (> 150 caracteres)
      if (img.altValue && img.altValue.length > 150) {
        results.push({
          ruleId: this.id,
          category: this.category,
          name: this.name,
          status: "warning",
          severity: "low",
          message: `El texto alternativo es excesivamente largo (${img.altValue.length} caracteres).`,
          url: target.url,
          viewport: viewport.name,
          selector: img.selector,
          htmlSnippet: img.html,
          expected: "Texto alternativo conciso (< 125-150 caracteres)",
          actual: `${img.altValue.length} caracteres`,
          wcag: "WCAG 2.2 - 1.1.1 Non-text Content",
          recommendation: "Hacer el texto alternativo más conciso o mover la descripción extensa al cuerpo de texto adyacente.",
          metadata: { alt: img.altValue },
          timestamp: new Date().toISOString(),
        });
        continue;
      }

      // 3. Alt con nombres genéricos sospechosos ("imagen", "foto", nombre de archivo)
      if (img.altValue) {
        const lowerAlt = img.altValue.trim().toLowerCase();
        const genericNames = ["foto", "imagen", "image", "picture", "logo", "dsc_", "img_"];
        if (
          genericNames.some((g) => lowerAlt === g || lowerAlt.endsWith(".jpg") || lowerAlt.endsWith(".png"))
        ) {
          results.push({
            ruleId: this.id,
            category: this.category,
            name: this.name,
            status: "warning",
            severity: "medium",
            message: `El texto alternativo parece genérico o un nombre de archivo: "${img.altValue}".`,
            url: target.url,
            viewport: viewport.name,
            selector: img.selector,
            htmlSnippet: img.html,
            expected: "Descripción contextual del contenido de la imagen",
            actual: img.altValue,
            wcag: "WCAG 2.2 - 1.1.1 Non-text Content",
            recommendation: "Proporcionar un texto alternativo que describa el significado de la imagen en vez de una palabra genérica.",
            metadata: { alt: img.altValue },
            timestamp: new Date().toISOString(),
          });
          continue;
        }
      }

      // Si es decorativa o tiene alt válido
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: isDecorative
          ? "Imagen decorativa identificada correctamente (alt='' o aria-hidden)."
          : "Imagen con texto alternativo válido.",
        url: target.url,
        viewport: viewport.name,
        selector: img.selector,
        actual: isDecorative ? "Decorativa" : `alt="${img.altValue}"`,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
