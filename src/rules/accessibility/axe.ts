import AxeBuilder from "@axe-core/playwright";
import axeCore from "axe-core";
import type { AuditResult, AuditSeverity, AuditStatus } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class AxeAuditRule implements AuditRule {
  readonly id = "accessibility.axe";
  readonly name = "Auditoría de Accesibilidad (Axe-Core)";
  readonly category = "accessibility";
  readonly description = "Ejecuta las validaciones WCAG de Axe-Core seleccionadas";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport, config } = context;

    try {
      const exclusionSel = buildExclusionSelector(context.exclusions, this.category);
      let builder = new AxeBuilder({ page });
      
      const configuredRules = config.rules?.accessibility?.axeRules;
      if (Array.isArray(configuredRules) && configuredRules.length === 0) {
        return results;
      }

      if (configuredRules && configuredRules.length > 0) {
        // Asegurarnos de que las reglas solicitadas son válidas en la versión actual de axe-core
        const validRulesSet = new Set(axeCore.getRules().map(r => r.ruleId));
        const safeRules = configuredRules.filter(r => validRulesSet.has(r));
        
        if (safeRules.length > 0) {
          builder = builder.withRules(safeRules);
        } else {
          builder = builder.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]);
        }
      } else {
        // Fallback si no mandan lista, aunque la UI debería mandar siempre las predeterminadas
        builder = builder.withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]);
      }

      if (exclusionSel) {
        // axe-core exclude accepts a string selector; it will ignore the element and all its children
        builder = builder.exclude(exclusionSel);
      }

      const axeResults = await builder.analyze();

      // 1. Mapear violaciones (prioridad alta)
      for (const violation of axeResults.violations) {
        const severity: AuditSeverity = this.mapImpactToSeverity(violation.impact);
        const wcagTags = violation.tags.filter((t) => t.startsWith("wcag")).join(", ");

        for (const node of violation.nodes) {
          const selector = node.target.join(" ");
          const htmlSnippet = node.html;

          // Si es severidad crítica o alta, intentamos capturar screenshot
          let screenshotPath: string | undefined;
          if (severity === "critical" || severity === "high") {
            screenshotPath = await context.saveScreenshot({
              elementSelector: selector,
              suffix: `axe_${violation.id}`,
            });
          }

          let colorContrastData = undefined;
          if (violation.id === "color-contrast") {
            const check = [...node.any, ...node.all, ...node.none].find(c => c.id === "color-contrast");
            if (check && check.data) {
              colorContrastData = check.data;
            }
          }

          results.push({
            ruleId: `axe.${violation.id}`,
            category: "accessibility",
            name: `Axe: ${violation.help}`,
            status: "failed",
            severity,
            message: violation.description,
            url: target.url,
            viewport: viewport.name,
            selector,
            htmlSnippet,
            expected: "Cumplimiento de pauta WCAG",
            actual: node.failureSummary || "Incumplimiento detectado",
            wcag: wcagTags || undefined,
            recommendation: `${violation.help}. Más información: ${violation.helpUrl}`,
            screenshotPath,
            metadata: {
              axeId: violation.id,
              impact: violation.impact,
              helpUrl: violation.helpUrl,
              tags: violation.tags,
              colorContrast: colorContrastData,
            },
            timestamp: new Date().toISOString(),
          });
        }
      }

      // 2. Mapear incompletos (como warning de revisión manual)
      // DESACTIVADO POR PETICIÓN DEL USUARIO: No mostrar resultados de revisión manual.
      /*
      for (const incomplete of axeResults.incomplete) {
        for (const node of incomplete.nodes) {
          results.push({
            ruleId: `axe.${incomplete.id}`,
            category: "accessibility",
            name: `Axe (Revisión manual): ${incomplete.help}`,
            status: "warning",
            severity: "low",
            message: `Verificación manual requerida: ${incomplete.description}`,
            url: target.url,
            viewport: viewport.name,
            selector: node.target.join(" "),
            htmlSnippet: node.html,
            wcag: incomplete.tags.filter((t) => t.startsWith("wcag")).join(", ") || undefined,
            recommendation: `Revisar manualmente el elemento según ${incomplete.helpUrl}`,
            metadata: {
              axeId: incomplete.id,
              helpUrl: incomplete.helpUrl,
            },
            timestamp: new Date().toISOString(),
          });
        }
      }
      */

      // 3. Mapear reglas que pasaron (para dar visibilidad de las pruebas exitosas)
      for (const pass of axeResults.passes) {
        const wcagTags = pass.tags.filter((t) => t.startsWith("wcag")).join(", ");
        
        results.push({
          ruleId: `axe.${pass.id}`,
          category: "accessibility",
          name: `Axe: ${pass.help}`,
          status: "passed",
          severity: "info",
          message: `${pass.description} (Validado en ${pass.nodes.length} elemento(s)).`,
          url: target.url,
          viewport: viewport.name,
          expected: "Cumplimiento de pauta WCAG",
          actual: "Pauta cumplida correctamente",
          wcag: wcagTags || undefined,
          metadata: {
            axeId: pass.id,
            helpUrl: pass.helpUrl,
            tags: pass.tags,
          },
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      results.push({
        ruleId: this.id,
        category: "accessibility",
        name: this.name,
        status: "error",
        severity: "high",
        message: `Error ejecutando axe-core: ${(error as Error).message}`,
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }

  private mapImpactToSeverity(impact: string | null | undefined): AuditSeverity {
    switch (impact) {
      case "critical":
        return "critical";
      case "serious":
        return "high";
      case "moderate":
        return "medium";
      case "minor":
        return "low";
      default:
        return "medium";
    }
  }
}
