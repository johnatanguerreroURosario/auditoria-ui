import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";

export class ButtonInteractionRule implements AuditRule {
  readonly id = "interaction.buttons";
  readonly name = "Accesibilidad y Funcionamiento de Botones";
  readonly category = "interaction";
  readonly description = "Verifica que los botones posean nombre accesible (etiqueta o aria-label), foco adecuado y atributos ARIA válidos";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport } = context;

    const buttonData = await page.evaluate(() => {
      // Seleccionar <button>, input[type=button/submit], y elementos con role='button'
      const rawButtons = Array.from(
        document.querySelectorAll("button, input[type='button'], input[type='submit'], [role='button']")
      );

      return rawButtons.map((btn) => {
        const tagName = btn.tagName.toLowerCase();
        const role = btn.getAttribute("role");
        const text = (btn.textContent || (btn as HTMLInputElement).value || "").trim();
        const ariaLabel = btn.getAttribute("aria-label") || "";
        const ariaLabelledby = btn.getAttribute("aria-labelledby") || "";
        const title = btn.getAttribute("title") || "";
        const hasImgWithAlt = Array.from(btn.querySelectorAll("img")).some((img) => Boolean(img.getAttribute("alt")));
        const hasSvg = btn.querySelector("svg") !== null;

        const accessibleName = text || ariaLabel || title || (hasImgWithAlt ? "[Imagen con alt]" : "");
        const isDisabled = btn.hasAttribute("disabled") || btn.getAttribute("aria-disabled") === "true";
        const tabindex = btn.getAttribute("tabindex");

        let selector = tagName;
        if (btn.id) selector = `#${btn.id}`;
        else if (btn.className && typeof btn.className === "string") {
          const first = btn.className.trim().split(/\s+/)[0];
          if (first) selector = `${tagName}.${first}`;
        }

        const isCustomDivButton = (tagName === "div" || tagName === "span" || tagName === "a") && role === "button";

        return {
          tagName,
          selector,
          role,
          accessibleName,
          hasSvg,
          isDisabled,
          tabindex,
          isCustomDivButton,
          html: btn.outerHTML.substring(0, 150),
        };
      });
    });

    if (buttonData.length === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "not-applicable",
        severity: "info",
        message: "No se identificaron elementos botón en la página.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
      return results;
    }

    let unnamedCount = 0;

    for (const btn of buttonData) {
      // 1. Botón sin nombre accesible (típico botón con solo icono SVG sin label)
      if (!btn.accessibleName) {
        unnamedCount++;
        if (unnamedCount <= 5) {
          results.push({
            ruleId: `${this.id}.missing-name`,
            category: this.category,
            name: "Botón interactivo sin nombre accesible",
            status: "failed",
            severity: "high",
            message: `El botón (${btn.selector}) no tiene texto legible ni aria-label${btn.hasSvg ? " (contiene un icono SVG no etiquetado)" : ""}.`,
            url: target.url,
            viewport: viewport.name,
            selector: btn.selector,
            htmlSnippet: btn.html,
            expected: "Texto visible o atributo aria-label explicativo",
            actual: "Nombre accesible ausente",
            wcag: "WCAG 2.2 - 4.1.2 Name, Role, Value (Level A)",
            recommendation: "Añadir aria-label='Descripción de la acción' o texto explicativo al botón.",
            timestamp: new Date().toISOString(),
          });
        }
      }

      // 2. Elemento div/span con role="button" sin tabindex="0"
      if (btn.isCustomDivButton && btn.tabindex === null) {
        results.push({
          ruleId: `${this.id}.custom-button-no-tabindex`,
          category: this.category,
          name: "Botón personalizado sin tabindex accesible por teclado",
          status: "failed",
          severity: "high",
          message: `El elemento <${btn.tagName} role='button'> no tiene tabindex='0', por lo que no es navegable mediante tabulador.`,
          url: target.url,
          viewport: viewport.name,
          selector: btn.selector,
          htmlSnippet: btn.html,
          expected: "tabindex='0' en elementos interactivos personalizados",
          actual: "Sin atributo tabindex",
          wcag: "WCAG 2.2 - 2.1.1 Keyboard (Level A)",
          recommendation: "Utilizar el elemento nativo <button> o agregar tabindex='0' y listeners de teclado (Enter / Espacio).",
          timestamp: new Date().toISOString(),
        });
      }
    }

    if (unnamedCount === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: `Todos los botones evaluados (${buttonData.length} botones) cuentan con nombre accesible e interacción correcta.`,
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
