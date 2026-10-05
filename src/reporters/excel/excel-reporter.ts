import * as fs from "node:fs";
import * as path from "node:path";
import ExcelJS from "exceljs";
import type { AuditResult } from "../../models/audit-result.js";
import type { AppConfig } from "../../models/config.js";

export class ExcelReporter {
  private outputDir: string;

  constructor(outputDir: string = "reports") {
    this.outputDir = path.resolve(process.cwd(), outputDir);
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }
  }

  async generate(results: AuditResult[], _config: AppConfig): Promise<string> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "Auditoría Web Automation Suite";
    workbook.created = new Date();

    // Estilo común para cabeceras
    const headerStyle: Partial<ExcelJS.Style> = {
      font: { name: "Segoe UI", size: 11, bold: true, color: { argb: "FFFFFFFF" } },
      fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } },
      alignment: { vertical: "middle", horizontal: "center" },
      border: {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "medium" },
        right: { style: "thin" },
      },
    };

    // 1. Hoja "Resumen"
    const summarySheet = workbook.addWorksheet("Resumen");
    summarySheet.columns = [
      { header: "URL", key: "url", width: 45 },
      { header: "Total Pruebas", key: "total", width: 15 },
      { header: "Passed", key: "passed", width: 12 },
      { header: "Failed", key: "failed", width: 12 },
      { header: "Warnings", key: "warnings", width: 12 },
      { header: "Errors", key: "errors", width: 12 },
      { header: "% Aprobación", key: "percent", width: 15 },
    ];

    const uniqueUrls = Array.from(new Set(results.map((r) => r.url)));
    for (const u of uniqueUrls) {
      const urlResults = results.filter((r) => r.url === u);
      const passed = urlResults.filter((r) => r.status === "passed" || r.status === "not-applicable").length;
      const failed = urlResults.filter((r) => r.status === "failed").length;
      const warnings = urlResults.filter((r) => r.status === "warning").length;
      const errors = urlResults.filter((r) => r.status === "error").length;
      const total = urlResults.length;
      const percent = total > 0 ? `${Math.round((passed / total) * 100)}%` : "N/A";

      summarySheet.addRow({
        url: u,
        total,
        passed,
        failed,
        warnings,
        errors,
        percent,
      });
    }

    // 2. Hoja "Resultados"
    const resultsSheet = workbook.addWorksheet("Resultados");
    resultsSheet.columns = [
      { header: "URL", key: "url", width: 35 },
      { header: "Viewport", key: "viewport", width: 12 },
      { header: "Categoría", key: "category", width: 15 },
      { header: "Regla", key: "name", width: 25 },
      { header: "Estado", key: "status", width: 12 },
      { header: "Severidad", key: "severity", width: 12 },
      { header: "Mensaje", key: "message", width: 40 },
      { header: "Selector", key: "selector", width: 25 },
      { header: "Expected", key: "expected", width: 25 },
      { header: "Actual", key: "actual", width: 25 },
      { header: "WCAG", key: "wcag", width: 20 },
      { header: "Recomendación", key: "recommendation", width: 40 },
      { header: "Evidencia", key: "screenshotPath", width: 30 },
    ];

    for (const r of results) {
      const statusLabels: Record<string, string> = {
        passed: "Superado",
        failed: "Fallo",
        warning: "Advertencia",
        error: "Error técnico",
        "not-applicable": "No Aplica",
      };
      const severityLabels: Record<string, string> = {
        critical: "Crítico",
        high: "Alto",
        medium: "Medio",
        low: "Bajo",
        info: "Informativo",
      };

      resultsSheet.addRow({
        url: r.url,
        viewport: r.viewport || "global",
        category: r.category,
        name: r.name || r.ruleId,
        status: statusLabels[r.status] || r.status.toUpperCase(),
        severity: severityLabels[r.severity] || r.severity.toUpperCase(),
        message: r.message,
        selector: r.selector || "-",
        expected: r.expected || "-",
        actual: r.actual || "-",
        wcag: r.wcag || "-",
        recommendation: r.recommendation || "-",
        screenshotPath: r.screenshotPath || "-",
      });
    }

    // 3. Hoja "Accesibilidad" (específica axe-core)
    const a11ySheet = workbook.addWorksheet("Accesibilidad");
    a11ySheet.columns = [
      { header: "URL", key: "url", width: 35 },
      { header: "Rule ID", key: "ruleId", width: 20 },
      { header: "Impact", key: "impact", width: 12 },
      { header: "Description", key: "description", width: 40 },
      { header: "Help", key: "help", width: 35 },
      { header: "WCAG Tags", key: "tags", width: 25 },
      { header: "HTML", key: "html", width: 40 },
      { header: "Selector", key: "selector", width: 25 },
      { header: "Help URL", key: "helpUrl", width: 35 },
    ];

    const axeResults = results.filter((r) => r.ruleId.startsWith("axe."));
    for (const ax of axeResults) {
      a11ySheet.addRow({
        url: ax.url,
        ruleId: (ax.metadata?.axeId as string) || ax.ruleId,
        impact: (ax.metadata?.impact as string) || ax.severity,
        description: ax.message,
        help: ax.name,
        tags: ax.wcag || "",
        html: ax.htmlSnippet || "-",
        selector: ax.selector || "-",
        helpUrl: ax.metadata?.helpUrl ? { text: ax.metadata.helpUrl as string, hyperlink: ax.metadata.helpUrl as string } : "-",
      });
    }

    // 4. Hoja "Imágenes"
    const imagesSheet = workbook.addWorksheet("Imágenes");
    imagesSheet.columns = [
      { header: "URL", key: "url", width: 35 },
      { header: "Image URL", key: "imageUrl", width: 40 },
      { header: "Selector", key: "selector", width: 25 },
      { header: "Formato", key: "format", width: 12 },
      { header: "Tamaño", key: "size", width: 15 },
      { header: "Alt", key: "alt", width: 30 },
      { header: "Estado", key: "status", width: 12 },
      { header: "Mensaje", key: "message", width: 35 },
    ];

    const imageResults = results.filter((r) => r.category === "images" || r.ruleId.includes("alt-text"));
    for (const img of imageResults) {
      const statusLabels: Record<string, string> = {
        passed: "Superado",
        failed: "Fallo",
        warning: "Advertencia",
        error: "Error técnico",
        "not-applicable": "No Aplica",
      };

      imagesSheet.addRow({
        url: img.url,
        imageUrl: (img.metadata?.imageUrl as string) || (img.metadata?.src as string) || "-",
        selector: img.selector || "-",
        format: (img.metadata?.format as string) || "-",
        size: img.actual || "-",
        alt: (img.metadata?.alt as string) || "-",
        status: statusLabels[img.status] || img.status.toUpperCase(),
        message: img.message,
      });
    }

    // Aplicar estilos de encabezados a todas las hojas
    [summarySheet, resultsSheet, a11ySheet, imagesSheet].forEach((sheet) => {
      sheet.getRow(1).height = 28;
      sheet.getRow(1).eachCell((cell) => {
        Object.assign(cell, headerStyle);
      });
      // Bordes y alineación básica para filas de datos
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber > 1) {
          row.eachCell((cell) => {
            cell.border = {
              top: { style: "thin", color: { argb: "FFE2E8F0" } },
              left: { style: "thin", color: { argb: "FFE2E8F0" } },
              bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
              right: { style: "thin", color: { argb: "FFE2E8F0" } },
            };
          });
        }
      });
    });

    const filePath = path.join(this.outputDir, "audit-report.xlsx");
    await workbook.xlsx.writeFile(filePath);
    return filePath;
  }
}
