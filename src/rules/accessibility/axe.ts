import AxeBuilder from "@axe-core/playwright";
import type { AuditResult, AuditSeverity, AuditStatus } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class AxeAuditRule implements AuditRule {
  readonly id: string;
  readonly name: string;
  readonly category = "accessibility";
  readonly description: string;
  readonly axeRules: string[] | undefined;

  constructor(
    id = "accessibility.axe",
    name = "Auditoría General de Accesibilidad (Axe-Core)",
    description = "Ejecuta el motor axe-core según estándares WCAG",
    axeRules?: string[]
  ) {
    this.id = id;
    this.name = name;
    this.description = description;
    this.axeRules = axeRules;
  }

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport } = context;

    try {
      const exclusionSel = buildExclusionSelector(context.exclusions, this.category);
      let builder = new AxeBuilder({ page });
      
      if (this.axeRules && this.axeRules.length > 0) {
        builder = builder.withRules(this.axeRules);
      } else {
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

      // Si no hubo violaciones
      if (results.length === 0) {
        results.push({
          ruleId: this.id,
          category: "accessibility",
          name: this.name,
          status: "passed",
          severity: "info",
          message: `La página cumple con todas las reglas automáticas evaluadas por axe-core (${axeResults.passes.length} pruebas superadas).`,
          url: target.url,
          viewport: viewport.name,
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
