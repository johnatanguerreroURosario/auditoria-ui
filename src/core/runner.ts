import type { AuditResult } from "../models/audit-result.js";
import type { AppConfig, UrlTarget, ViewportConfig } from "../models/config.js";
import type { AuditContext, NetworkImageCapture } from "../models/rule.js";
import { BrowserManager } from "./browser.js";
import { EvidenceManager } from "./evidence.js";
import { RuleRegistry } from "./registry.js";
import { HtmlReporter } from "../reporters/html/html-reporter.js";
import { ExcelReporter } from "../reporters/excel/excel-reporter.js";
import { isSelectorExcluded } from "./exclusion-helper.js";

export type ProgressEvent =
  | { type: "total_rules"; count: number }
  | { type: "url_start"; url: string }
  | { type: "viewport_start"; viewport: string }
  | { type: "rule_start"; ruleId: string; ruleName: string }
  | { type: "rule_done"; ruleId: string; ruleName: string; resultCount: number };

export interface RunnerOptions {
  config: AppConfig;
  registry: RuleRegistry;
  headed?: boolean;
  filterCategory?: string;
  outputDir?: string;
  onProgress?: (event: ProgressEvent) => void;
}

export interface RunnerExecutionSummary {
  results: AuditResult[];
  htmlReportPath: string;
  excelReportPath: string;
  durationMs: number;
}

export class AuditRunner {
  private config: AppConfig;
  private registry: RuleRegistry;
  private browserManager: BrowserManager;
  private evidenceManager: EvidenceManager;
  private htmlReporter: HtmlReporter;
  private excelReporter: ExcelReporter;
  private filterCategory?: string;
  private onProgress?: (event: ProgressEvent) => void;

  constructor(options: RunnerOptions) {
    this.config = options.config;
    this.registry = options.registry;
    this.browserManager = new BrowserManager({ headed: options.headed });
    this.evidenceManager = new EvidenceManager(options.outputDir || "reports");
    this.htmlReporter = new HtmlReporter(options.outputDir || "reports");
    this.excelReporter = new ExcelReporter(options.outputDir || "reports");
    this.filterCategory = options.filterCategory;
    this.onProgress = options.onProgress;
  }

  async run(): Promise<RunnerExecutionSummary> {
    const startTime = Date.now();
    const allResults: AuditResult[] = [];
    const activeRules = this.registry.getActiveRules(this.config, this.filterCategory);

    console.log(`\n======================================================`);
    console.log(`🚀 Iniciando Suite de Auditoría: "${this.config.project.name}"`);
    console.log(`📋 URLs: ${this.config.urls.length} | Viewports: ${this.config.viewports.length} | Reglas activas: ${activeRules.length}`);
    if (this.filterCategory) {
      console.log(`🎯 Filtrado por categoría: "${this.filterCategory}"`);
    }
    console.log(`======================================================\n`);

    // Notify total rules count (URLs × viewports × rules)
    this.onProgress?.({
      type: "total_rules",
      count: this.config.urls.length * this.config.viewports.length * activeRules.length,
    });

    try {
      await this.browserManager.init();

      for (const target of this.config.urls) {
        console.log(`\n🌐 Auditando URL: ${target.url} [${target.type || "general"}]`);
        this.onProgress?.({ type: "url_start", url: target.url });

        for (const viewport of this.config.viewports) {
          console.log(`  📱 Viewport: ${viewport.name} (${viewport.width}x${viewport.height})`);
          this.onProgress?.({ type: "viewport_start", viewport: viewport.name });
          const viewportResults = await this.auditPageInViewport(target, viewport, activeRules);
          allResults.push(...viewportResults);
        }
      }
    } finally {
      await this.browserManager.close();
    }

    // Generar reportes finales
    console.log(`\n📊 Generando reportes consolidados...`);
    const auditDurationMs = Date.now() - startTime;
    const htmlReportPath = await this.htmlReporter.generate(allResults, this.config, { durationMs: auditDurationMs });
    const excelReportPath = await this.excelReporter.generate(allResults, this.config);
    const durationMs = Date.now() - startTime;

    console.log(`✅ Reporte HTML:  ${htmlReportPath}`);
    console.log(`✅ Reporte Excel: ${excelReportPath}`);
    console.log(`⏱️ Tiempo total: ${(durationMs / 1000).toFixed(2)}s\n`);

    return {
      results: allResults,
      htmlReportPath,
      excelReportPath,
      durationMs,
    };
  }

  private async auditPageInViewport(
    target: UrlTarget,
    viewport: ViewportConfig,
    rules: ReturnType<RuleRegistry["getActiveRules"]>
  ): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { context, page } = await this.browserManager.createContext(viewport);
    const interceptedImages = new Map<string, NetworkImageCapture>();

    // Interceptar respuestas de imágenes para registrar peso real y MIME type
    page.on("response", async (response) => {
      try {
        const ct = response.headers()["content-type"] || "";
        if (ct.startsWith("image/") || response.url().match(/\.(png|jpe?g|webp|avif|gif|svg)(\?.*)?$/i)) {
          const body = await response.body().catch(() => null);
          if (body) {
            interceptedImages.set(response.url(), {
              url: response.url(),
              sizeBytes: body.length,
              contentType: ct,
            });
          }
        }
      } catch {
        // Ignorar fallos de captura de assets individuales
      }
    });

    try {
      // Navegación con timeout prudente y espera de DOM
      await page.goto(target.url, { waitUntil: "domcontentloaded", timeout: 30000 });
      // Breve estabilización para renderizado reactivo / animaciones
      await page.waitForTimeout(1000);
    } catch (navError) {
      console.error(`    ❌ Error al cargar URL: ${(navError as Error).message}`);
      await context.close();

      results.push({
        ruleId: "system.navigation",
        category: "system",
        name: "Carga de página",
        status: "error",
        severity: "critical",
        message: `No fue posible cargar la URL en el tiempo esperado: ${(navError as Error).message}`,
        url: target.url,
        viewport: viewport.name,
        expected: "Respuesta HTTP exitosa y carga de DOM",
        actual: (navError as Error).message,
        recommendation: "Verificar disponibilidad del servidor, certificados SSL o conectividad de red.",
        timestamp: new Date().toISOString(),
      });
      return results;
    }

    // Preparar el contexto de auditoría inyectado a las reglas
    const auditContext: AuditContext = {
      page,
      target,
      viewport,
      config: this.config,
      interceptedImages,
      exclusions: this.config.exclusions,
      isExcluded: (selector: string, category?: string) =>
        isSelectorExcluded(selector, this.config.exclusions, category),
      saveScreenshot: async (options) => {
        return this.evidenceManager.capture({
          page,
          url: target.url,
          viewport: viewport.name,
          ruleId: options?.suffix || "audit",
          elementSelector: options?.elementSelector,
          suffix: options?.suffix,
        });
      },
    };

    // Ejecutar cada regla aisladamente
    for (const rule of rules) {
      this.onProgress?.({ type: "rule_start", ruleId: rule.id, ruleName: rule.name });
      try {
        const ruleResults = await rule.run(auditContext);
        results.push(...ruleResults);
        this.onProgress?.({ type: "rule_done", ruleId: rule.id, ruleName: rule.name, resultCount: ruleResults.length });
      } catch (ruleError) {
        console.warn(`    ⚠️ Error técnico en regla [${rule.id}]: ${(ruleError as Error).message}`);
        const errorResult = {
          ruleId: rule.id,
          category: rule.category,
          name: rule.name,
          status: "error" as const,
          severity: "high" as const,
          message: `La regla falló internamente durante su evaluación: ${(ruleError as Error).message}`,
          url: target.url,
          viewport: viewport.name,
          expected: "Ejecución técnica sin excepciones",
          actual: (ruleError as Error).message,
          recommendation: "Revisar logs técnicos o selectores utilizados en la regla.",
          timestamp: new Date().toISOString(),
        };
        results.push(errorResult);
        this.onProgress?.({ type: "rule_done", ruleId: rule.id, ruleName: rule.name, resultCount: 1 });
      }
    }

    await context.close();
    return results;
  }
}
