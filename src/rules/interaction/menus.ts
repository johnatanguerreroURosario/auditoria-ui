import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class MenuInteractionRule implements AuditRule {
  readonly id = "interaction.menus";
  readonly name = "Funcionamiento e Interacción de Menús de Navegación";
  readonly category = "interaction";
  readonly description = "Verifica la estructura accesible de navegación y la interacción de despliegue/cierre en menús";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport } = context;

    // 1. Identificar presencia de navegación accesible
    const exclusionSel = buildExclusionSelector(context.exclusions, this.category);

    const navInfo = await page.evaluate((exSel) => {
      const rawNavElements = Array.from(document.querySelectorAll("nav, [role='navigation']"));
      const navElements = exSel ? rawNavElements.filter(el => !el.closest(exSel)) : rawNavElements;
      const navCount = navElements.length;
      const navLinksCount = navElements.reduce((acc, nav) => acc + nav.querySelectorAll("a").length, 0);

      // Buscar toggles de menú por roles ARIA y semántica
      const rawMenuButtons = Array.from(
        document.querySelectorAll(
          "button[aria-expanded], [role='button'][aria-expanded], button[aria-haspopup], [aria-label*='men' i], [aria-label*='nav' i]"
        )
      );
      const menuButtons = exSel ? rawMenuButtons.filter(el => !el.closest(exSel)) : rawMenuButtons;

      const candidate = menuButtons[0];
      let toggleData = null;
      if (candidate) {
        let sel = candidate.tagName.toLowerCase();
        if (candidate.id) sel = `#${candidate.id}`;
        else if (candidate.getAttribute("aria-label")) {
          sel += `[aria-label="${candidate.getAttribute("aria-label")}"]`;
        }

        toggleData = {
          selector: sel,
          hasExpanded: candidate.hasAttribute("aria-expanded"),
          initialExpanded: candidate.getAttribute("aria-expanded"),
          hasControls: candidate.hasAttribute("aria-controls"),
          controlsTarget: candidate.getAttribute("aria-controls"),
        };
      }

      return {
        navCount,
        navLinksCount,
        toggleData,
      };
    }, exclusionSel);

    // 2. Si no hay elementos <nav> o role="navigation"
    if (navInfo.navCount === 0) {
      results.push({
        ruleId: `${this.id}.missing-nav-landmark`,
        category: this.category,
        name: "Ausencia de punto de referencia de navegación (<nav> o role='navigation')",
        status: "warning",
        severity: "medium",
        message: "No se encontró ningún elemento con etiqueta semántica <nav> ni role='navigation'.",
        url: target.url,
        viewport: viewport.name,
        expected: "<nav> o role='navigation'",
        actual: "Sin landmark de navegación",
        wcag: "WCAG 2.2 - 1.3.1 Info and Relationships / 2.4.1 Bypass Blocks",
        recommendation: "Encapsular la navegación principal dentro de una etiqueta <nav> accesible.",
        timestamp: new Date().toISOString(),
      });
    }

    // 3. Probar interacción de toggle si existe botón de menú
    if (navInfo.toggleData) {
      const { selector, hasExpanded, initialExpanded } = navInfo.toggleData;

      if (!hasExpanded) {
        results.push({
          ruleId: `${this.id}.aria-expanded-missing`,
          category: this.category,
          name: "Botón de despliegue de menú sin atributo 'aria-expanded'",
          status: "warning",
          severity: "medium",
          message: `El botón de menú (${selector}) no comunica dinámicamente su estado con el atributo aria-expanded.`,
          url: target.url,
          viewport: viewport.name,
          selector,
          expected: "aria-expanded='false' (cerrado) o 'true' (abierto)",
          actual: "Atributo aria-expanded ausente",
          wcag: "WCAG 2.2 - 4.1.2 Name, Role, Value",
          recommendation: "Agregar aria-expanded='false' al botón del menú y actualizarlo dinámicamente a 'true' al desplegarlo.",
          timestamp: new Date().toISOString(),
        });
      } else {
        // Intentar interactuar con el botón para verificar que responde
        try {
          const btn = page.locator(selector).first();
          if (await btn.isVisible()) {
            await btn.click({ timeout: 1500 });
            await page.waitForTimeout(300);

            const newExpanded = await btn.getAttribute("aria-expanded");
            const stateChanged = newExpanded !== initialExpanded;

            if (stateChanged) {
              results.push({
                ruleId: `${this.id}.toggle-interaction`,
                category: this.category,
                name: "Interacción y cambio de estado de menú exitosos",
                status: "passed",
                severity: "info",
                message: `El botón de menú cambió su estado aria-expanded de "${initialExpanded}" a "${newExpanded}" al activarlo.`,
                url: target.url,
                viewport: viewport.name,
                selector,
                actual: `Estado actualizado a ${newExpanded}`,
                timestamp: new Date().toISOString(),
              });

              // Revertir (cerrar el menú)
              await btn.click({ timeout: 1500 });
            }
          }
        } catch {
          // Si no se puede hacer click por algún motivo de animación, no lanzar error fatal
        }
      }
    } else {
      // En desktop o páginas sin dropdown toggle
      if (navInfo.navLinksCount > 0) {
        results.push({
          ruleId: this.id,
          category: this.category,
          name: this.name,
          status: "passed",
          severity: "info",
          message: `Estructura de navegación estática correcta (${navInfo.navLinksCount} enlaces dentro de elementos de navegación).`,
          url: target.url,
          viewport: viewport.name,
          timestamp: new Date().toISOString(),
        });
      }
    }

    return results;
  }
}
