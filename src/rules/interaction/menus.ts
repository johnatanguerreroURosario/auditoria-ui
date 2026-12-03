import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class MenuInteractionRule implements AuditRule {
  readonly id = "interaction.menus";
  readonly name = "Interacción Dinámica de Menús (aria-expanded)";
  readonly category = "interaction";
  readonly description = "Verifica que el botón del menú despliegue correctamente y actualice dinámicamente su estado aria-expanded";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport } = context;

    // 1. Identificar presencia de navegación accesible
    const exclusionSel = buildExclusionSelector(context.exclusions, this.category);

    const navInfo = await page.evaluate((exSel) => {
      // 1. Buscar únicamente elementos interactivos (button o role='button')
      const rawCandidates = Array.from(
        document.querySelectorAll(
          "button, [role='button'], input[type='button']"
        )
      );

      // Excluir elementos dentro de contenedores omitidos
      const candidates = exSel ? rawCandidates.filter(el => !el.closest(exSel)) : rawCandidates;

      // 2. Filtrar únicamente candidatos que sean disparadores de menú y que sean VISIBLES en el viewport actual
      const menuToggles = candidates.filter((el) => {
        // Ignorar si no es visible en pantalla en este viewport
        const style = window.getComputedStyle(el);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          style.opacity === "0" ||
          (el instanceof HTMLElement && el.offsetParent === null && style.position !== "fixed")
        ) {
          return false;
        }

        // Señales fuertes de ser un toggle de menú:
        const hasExpanded = el.hasAttribute("aria-expanded");
        const hasPopup = el.getAttribute("aria-haspopup") === "true" || el.getAttribute("aria-haspopup") === "menu";
        const label = (el.getAttribute("aria-label") || "").toLowerCase();
        const idClass = `${el.id} ${el.className}`.toLowerCase();
        const isBurgerOrToggle =
          /burger|hamb|menu-toggle|navbar-toggler|nav-toggle|toggle-menu/.test(idClass) ||
          /(abrir|desplegar|mostrar|cerrar|toggle)\s+men/i.test(label) ||
          label === "menú" ||
          label === "menu";

        return hasExpanded || hasPopup || isBurgerOrToggle;
      });

      const candidate = menuToggles[0];
      let toggleData = null;
      if (candidate) {
        let sel = candidate.tagName.toLowerCase();
        if (candidate.id) {
          sel = `#${candidate.id}`;
        } else if (candidate.className && typeof candidate.className === "string") {
          const firstClass = candidate.className.trim().split(/\s+/)[0];
          if (firstClass) sel += `.${firstClass}`;
        } else if (candidate.getAttribute("aria-label")) {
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
        toggleData,
      };
    }, exclusionSel);

    // Probar interacción de toggle si existe botón de menú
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
            } else {
              results.push({
                ruleId: `${this.id}.toggle-no-state-change`,
                category: this.category,
                name: "El botón de menú no actualizó su estado 'aria-expanded'",
                status: "warning",
                severity: "medium",
                message: `Al hacer clic en el botón de menú (${selector}), el atributo aria-expanded permaneció en "${initialExpanded}".`,
                url: target.url,
                viewport: viewport.name,
                selector,
                expected: "Cambio dinámico de aria-expanded al activar el menú",
                actual: `aria-expanded="${newExpanded}" (sin cambios)`,
                wcag: "WCAG 2.2 - 4.1.2 Name, Role, Value",
                recommendation: "Actualizar dinámicamente el atributo aria-expanded entre 'false' y 'true' cuando el usuario abre o cierra el menú.",
                timestamp: new Date().toISOString(),
              });
            }
          }
        } catch {
          // Si no se puede hacer click por algún motivo de animación, no lanzar error fatal
        }
      }
    } else {
      // En desktop o páginas sin dropdown toggle
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "not-applicable",
        severity: "info",
        message: `No se detectaron botones de despliegue de menú interactivos.`,
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
