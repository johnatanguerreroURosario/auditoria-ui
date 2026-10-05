import * as fs from "node:fs";
import * as path from "node:path";
import type { AuditResult } from "../../models/audit-result.js";
import type { AppConfig } from "../../models/config.js";

/** Marcador presente en frontend/report.html donde se inyectan los datos del reporte */
const DATA_PLACEHOLDER = "<!--AUDIT_REPORT_DATA-->";

export interface HtmlReportMeta {
  durationMs?: number;
}

export class HtmlReporter {
  private outputDir: string;

  constructor(outputDir: string = "reports") {
    this.outputDir = path.resolve(process.cwd(), outputDir);
    if (!fs.existsSync(this.outputDir)) {
      fs.mkdirSync(this.outputDir, { recursive: true });
    }
  }

  /**
   * Genera el reporte HTML. Usa la plantilla React compilada (frontend/dist-report/report.html),
   * de modo que el archivo descargado se ve igual al panel de resultados de la UI.
   * Si la plantilla no existe (no se ha ejecutado `npm run build:report`), usa la plantilla legacy.
   */
  async generate(results: AuditResult[], config: AppConfig, meta: HtmlReportMeta = {}): Promise<string> {
    const templatePath = HtmlReporter.resolveTemplatePath();
    if (!templatePath) {
      console.warn(
        "[HtmlReporter] Plantilla React no encontrada (frontend/dist-report/report.html). " +
          "Ejecuta `npm run build:report`. Se usará la plantilla legacy."
      );
      return this.generateLegacy(results, config);
    }

    const template = fs.readFileSync(templatePath, "utf-8");
    const data = {
      projectName: config.project.name,
      generatedAt: new Date().toISOString(),
      durationMs: meta.durationMs,
      results: results.map((r) => this.embedScreenshot(r)),
    };

    // Escapar "<" evita que un "</script>" dentro de los datos (htmlSnippet) cierre el bloque
    const json = JSON.stringify(data).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
    const dataScript = `<script>window.__AUDIT_REPORT__ = ${json};</script>`;
    const title = `<title>Reporte de Auditoría - ${this.escapeHtml(config.project.name)}</title>`;

    // Se usan funciones como reemplazo para que los "$" de los datos no se interpreten como patrones
    let html = template.includes(DATA_PLACEHOLDER)
      ? template.replace(DATA_PLACEHOLDER, () => dataScript)
      : template.replace("</head>", () => `${dataScript}</head>`);
    html = html.replace(/<title>[\s\S]*?<\/title>/, () => title);

    const filePath = path.join(this.outputDir, "audit-report.html");
    fs.writeFileSync(filePath, html, "utf-8");
    return filePath;
  }

  /** Ubicación de la plantilla compilada. Se puede sobrescribir con AUDIT_REPORT_TEMPLATE. */
  static resolveTemplatePath(): string | undefined {
    const candidates = [
      process.env.AUDIT_REPORT_TEMPLATE,
      path.resolve(process.cwd(), "frontend", "dist-report", "report.html"),
    ].filter((p): p is string => Boolean(p));
    return candidates.find((p) => fs.existsSync(p));
  }

  /** Convierte la ruta de la captura en un data URI para que el reporte funcione sin archivos externos. */
  private embedScreenshot(result: AuditResult): AuditResult {
    const shot = result.screenshotPath;
    if (!shot || shot.startsWith("data:")) return result;

    const candidates = [
      path.isAbsolute(shot) ? shot : undefined,
      path.resolve(process.cwd(), "reports", shot),
      path.resolve(this.outputDir, shot),
    ].filter((p): p is string => Boolean(p));

    const file = candidates.find((p) => fs.existsSync(p));
    if (!file) return result;

    try {
      const base64 = fs.readFileSync(file).toString("base64");
      return { ...result, screenshotPath: `data:image/png;base64,${base64}` };
    } catch {
      return result;
    }
  }

  /** Plantilla anterior (tema oscuro), usada solo como respaldo si no existe la plantilla React. */
  private async generateLegacy(results: AuditResult[], config: AppConfig): Promise<string> {
    const filePath = path.join(this.outputDir, "audit-report.html");

    // Calcular estadísticas globales
    const totalTests = results.length;
    const passed = results.filter((r) => r.status === "passed" || r.status === "not-applicable").length;
    const failed = results.filter((r) => r.status === "failed").length;
    const warnings = results.filter((r) => r.status === "warning").length;
    const errors = results.filter((r) => r.status === "error").length;

    const uniqueUrls = Array.from(new Set(results.map((r) => r.url)));
    const urlsWithFailures = Array.from(
      new Set(results.filter((r) => r.status === "failed" || r.status === "error").map((r) => r.url))
    );
    const successfulUrls = uniqueUrls.length - urlsWithFailures.length;

    // Estadísticas por categoría
    const categories = Array.from(new Set(results.map((r) => r.category)));
    const categoryStats = categories.map((cat) => {
      const catResults = results.filter((r) => r.category === cat);
      const catPassed = catResults.filter((r) => r.status === "passed" || r.status === "not-applicable").length;
      const catFailed = catResults.filter((r) => r.status === "failed").length;
      const catWarnings = catResults.filter((r) => r.status === "warning").length;
      const catTotal = catResults.length;
      const percentage = catTotal > 0 ? Math.round((catPassed / catTotal) * 100) : 100;
      return {
        category: cat,
        total: catTotal,
        passed: catPassed,
        failed: catFailed,
        warnings: catWarnings,
        percentage,
      };
    });

    const resultsJson = JSON.stringify(results);

    const htmlContent = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reporte de Auditoría Web - ${this.escapeHtml(config.project.name)}</title>
  <style>
    :root {
      --bg-main: #0f172a;
      --bg-card: #1e293b;
      --bg-card-hover: #334155;
      --text-main: #f8fafc;
      --text-muted: #94a3b8;
      --border-color: #334155;
      
      --color-pass: #10b981;
      --color-fail: #ef4444;
      --color-warn: #f59e0b;
      --color-error: #dc2626;
      --color-info: #3b82f6;
      
      --sev-critical: #991b1b;
      --sev-high: #ef4444;
      --sev-medium: #f59e0b;
      --sev-low: #64748b;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background-color: var(--bg-main);
      color: var(--text-main);
      line-height: 1.5;
      padding: 24px;
    }

    .container { max-width: 1400px; margin: 0 auto; }
    
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 24px;
      border-bottom: 1px solid var(--border-color);
      margin-bottom: 24px;
    }
    .header-title h1 { font-size: 1.8rem; font-weight: 700; color: #fff; }
    .header-title p { color: var(--text-muted); font-size: 0.9rem; margin-top: 4px; }

    /* Resumen Cards */
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .summary-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: 10px;
      padding: 16px;
      text-align: center;
    }
    .summary-card .number { font-size: 2rem; font-weight: 800; }
    .summary-card .label { font-size: 0.85rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .card-passed .number { color: var(--color-pass); }
    .card-failed .number { color: var(--color-fail); }
    .card-warnings .number { color: var(--color-warn); }
    .card-errors .number { color: var(--color-error); }

    /* Category compliance */
    .category-section {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: 10px;
      padding: 20px;
      margin-bottom: 24px;
    }
    .category-section h2 { font-size: 1.2rem; margin-bottom: 16px; }
    .category-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
    }
    .cat-item { display: flex; flex-direction: column; gap: 6px; }
    .cat-header { display: flex; justify-content: space-between; font-size: 0.9rem; font-weight: 600; }
    .progress-bar {
      height: 10px;
      background: #334155;
      border-radius: 5px;
      overflow: hidden;
    }
    .progress-fill {
      height: 100%;
      background: linear-gradient(90deg, #10b981, #06b6d4);
      transition: width 0.3s;
    }

    /* Filters */
    .filter-panel {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-radius: 10px;
      padding: 16px;
      margin-bottom: 24px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }
    .filter-panel select, .filter-panel input {
      background: #0f172a;
      border: 1px solid var(--border-color);
      color: #fff;
      padding: 8px 12px;
      border-radius: 6px;
      font-size: 0.85rem;
      outline: none;
    }
    .filter-panel input { flex: 1; min-width: 200px; }

    /* Table / Results Cards */
    .results-count { margin-bottom: 12px; font-size: 0.9rem; color: var(--text-muted); }
    .results-list { display: flex; flex-direction: column; gap: 12px; }

    .result-card {
      background: var(--bg-card);
      border: 1px solid var(--border-color);
      border-left: 5px solid #64748b;
      border-radius: 8px;
      padding: 16px;
      transition: background 0.15s;
    }
    .result-card:hover { background: var(--bg-card-hover); }
    .result-card.status-passed { border-left-color: var(--color-pass); }
    .result-card.status-failed { border-left-color: var(--color-fail); }
    .result-card.status-warning { border-left-color: var(--color-warn); }
    .result-card.status-error { border-left-color: var(--color-error); }
    .result-card.status-not-applicable { border-left-color: #10b981; }

    .card-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 8px;
    }
    .card-title {
      font-weight: 700;
      font-size: 1.05rem;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 0.75rem;
      font-weight: 700;
      text-transform: uppercase;
    }
    .badge-passed { background: #064e3b; color: #6ee7b7; }
    .badge-failed { background: #7f1d1d; color: #fca5a5; }
    .badge-warning { background: #78350f; color: #fde68a; }
    .badge-error { background: #450a0a; color: #f87171; }
    .badge-not-applicable { background: #064e3b; color: #a7f3d0; }

    .badge-sev-critical { background: #991b1b; color: #fee2e2; }
    .badge-sev-high { background: #b91c1c; color: #fee2e2; }
    .badge-sev-medium { background: #b45309; color: #fef3c7; }
    .badge-sev-low { background: #334155; color: #cbd5e1; }

    .meta-details {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 8px;
      margin-top: 10px;
      font-size: 0.85rem;
      color: var(--text-muted);
    }
    .meta-item strong { color: #cbd5e1; }
    
    .detail-box {
      margin-top: 10px;
      padding: 10px;
      background: #0f172a;
      border-radius: 6px;
      font-size: 0.85rem;
      font-family: monospace;
      overflow-x: auto;
    }
    .recommendation-box {
      margin-top: 8px;
      padding: 8px 12px;
      background: rgba(59, 130, 246, 0.1);
      border-left: 3px solid #3b82f6;
      border-radius: 4px;
      font-size: 0.85rem;
      color: #bfdbfe;
    }
    .evidence-btn {
      display: inline-block;
      margin-top: 8px;
      background: #2563eb;
      color: #fff;
      padding: 4px 10px;
      border-radius: 4px;
      text-decoration: none;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .evidence-btn:hover { background: #1d4ed8; }

    /* Modal Evidence */
    .modal {
      display: none;
      position: fixed;
      z-index: 1000;
      top: 0; left: 0; width: 100%; height: 100%;
      background: rgba(0,0,0,0.85);
      justify-content: center;
      align-items: center;
    }
    .modal.active { display: flex; }
    .modal-content {
      max-width: 90%;
      max-height: 90%;
      background: #1e293b;
      padding: 16px;
      border-radius: 8px;
      position: relative;
    }
    .modal-content img { max-width: 100%; max-height: 80vh; object-fit: contain; }
    .modal-close {
      position: absolute;
      top: 8px; right: 12px;
      background: none; border: none;
      color: #fff; font-size: 1.5rem; cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="header-title">
        <h1>📊 Suite de Auditoría Web Automatizada</h1>
        <p>Proyecto: <strong>${this.escapeHtml(config.project.name)}</strong> | Fecha: ${new Date().toLocaleString()}</p>
      </div>
    </header>

    <!-- Resumen Cards -->
    <div class="summary-grid">
      <div class="summary-card">
        <div class="number">${uniqueUrls.length}</div>
        <div class="label">URLs Evaluadas (${successfulUrls} OK)</div>
      </div>
      <div class="summary-card">
        <div class="number">${totalTests}</div>
        <div class="label">Pruebas Totales</div>
      </div>
      <div class="summary-card card-passed">
        <div class="number">${passed}</div>
        <div class="label">Superadas (PASS)</div>
      </div>
      <div class="summary-card card-failed">
        <div class="number">${failed}</div>
        <div class="label">Fallidas (FAIL)</div>
      </div>
      <div class="summary-card card-warnings">
        <div class="number">${warnings}</div>
        <div class="label">Advertencias (WARN)</div>
      </div>
      <div class="summary-card card-errors">
        <div class="number">${errors}</div>
        <div class="label">Errores Técnicos</div>
      </div>
    </div>

    <!-- Cumplimiento por Categoría -->
    <div class="category-section">
      <h2>Cumplimiento por Categoría</h2>
      <div class="category-grid">
        ${categoryStats
          .map(
            (c) => `
          <div class="cat-item">
            <div class="cat-header">
              <span>${this.escapeHtml(c.category.toUpperCase())}</span>
              <span>${c.percentage}% (${c.passed}/${c.total})</span>
            </div>
            <div class="progress-bar">
              <div class="progress-fill" style="width: ${c.percentage}%"></div>
            </div>
          </div>
        `
          )
          .join("")}
      </div>
    </div>

    <!-- Filtros Interactivos -->
    <div class="filter-panel">
      <input type="text" id="searchInput" placeholder="Buscar por selector, regla, mensaje o WCAG...">
      
      <select id="statusFilter">
        <option value="">Todos los Estados</option>
        <option value="failed">Fallidos (FAIL)</option>
        <option value="warning">Advertencias (WARN)</option>
        <option value="passed">Superados (PASS)</option>
        <option value="error">Errores Técnicos</option>
        <option value="not-applicable">No Aplica</option>
      </select>

      <select id="categoryFilter">
        <option value="">Todas las Categorías</option>
        ${categories.map((c) => `<option value="${c}">${c}</option>`).join("")}
      </select>

      <select id="severityFilter">
        <option value="">Todas las Severidades</option>
        <option value="critical">Critical</option>
        <option value="high">High</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
        <option value="info">Info</option>
      </select>

      <select id="urlFilter">
        <option value="">Todas las URLs</option>
        ${uniqueUrls.map((u) => `<option value="${u}">${u}</option>`).join("")}
      </select>
    </div>

    <div class="results-count" id="resultsCount">Mostrando ${results.length} resultados</div>

    <!-- Lista de Resultados Dinámicos -->
    <div class="results-list" id="resultsList"></div>
  </div>

  <!-- Modal para Visualización de Screenshot -->
  <div class="modal" id="evidenceModal">
    <div class="modal-content">
      <button class="modal-close" onclick="closeModal()">&times;</button>
      <img id="modalImg" src="" alt="Evidencia de fallo">
    </div>
  </div>

  <script>
    const allResults = ${resultsJson};

    function renderResults(items) {
      const container = document.getElementById('resultsList');
      const countLabel = document.getElementById('resultsCount');
      countLabel.textContent = 'Mostrando ' + items.length + ' de ' + allResults.length + ' resultados';

      if (items.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding: 40px; color: #94a3b8;">No se encontraron resultados con los filtros seleccionados.</div>';
        return;
      }

      container.innerHTML = items.map(item => {
        const statusClass = 'status-' + item.status;
        const badgeStatus = '<span class="badge badge-' + item.status + '">' + item.status.toUpperCase() + '</span>';
        const badgeSev = item.severity ? '<span class="badge badge-sev-' + item.severity + '">' + item.severity.toUpperCase() + '</span>' : '';
        const wcagBadge = item.wcag ? '<span class="badge" style="background:#1e3a8a; color:#bfdbfe;">' + item.wcag + '</span>' : '';
        const viewportBadge = item.viewport ? '<span class="badge" style="background:#334155; color:#cbd5e1;">' + item.viewport + '</span>' : '';

        return \`
          <div class="result-card \${statusClass}">
            <div class="card-top">
              <div class="card-title">
                \${badgeStatus}
                \${badgeSev}
                \${viewportBadge}
                <span>\${escapeHtml(item.name || item.ruleId)}</span>
              </div>
              <div>\${wcagBadge}</div>
            </div>

            <div style="font-size: 0.95rem; margin-top: 4px; color: #e2e8f0;">
              \${escapeHtml(item.message)}
            </div>

            <div class="meta-details">
              <div class="meta-item"><strong>URL:</strong> <a href="\${item.url}" target="_blank" style="color: #38bdf8; text-decoration: none;">\${escapeHtml(item.url)}</a></div>
              <div class="meta-item"><strong>Categoría:</strong> \${escapeHtml(item.category)}</div>
              \${item.selector ? \`<div class="meta-item"><strong>Selector:</strong> <code>\${escapeHtml(item.selector)}</code></div>\` : ''}
              \${item.actual ? \`<div class="meta-item"><strong>Detectado:</strong> \${escapeHtml(item.actual)}</div>\` : ''}
              \${item.expected ? \`<div class="meta-item"><strong>Esperado:</strong> \${escapeHtml(item.expected)}</div>\` : ''}
            </div>

            \${item.htmlSnippet ? \`<div class="detail-box"><code>\${escapeHtml(item.htmlSnippet)}</code></div>\` : ''}

            \${item.recommendation ? \`<div class="recommendation-box">💡 <strong>Recomendación:</strong> \${linkify(escapeHtml(item.recommendation))}</div>\` : ''}

            \${item.metadata && item.metadata.colorContrast ? \`
              <div style="margin-top: 16px; padding: 16px; border: 1px solid #e2e8f0; border-radius: 8px; background-color: #f8fafc; display: flex; flex-wrap: wrap; gap: 16px; align-items: center;">
                <div style="width: 250px; height: 96px; border-radius: 6px; display: flex; align-items: center; justify-content: center; font-family: sans-serif; font-weight: 500; text-align: center; border: 1px solid #e2e8f0; box-shadow: inset 0 2px 4px 0 rgb(0 0 0 / 0.05); background-color: \${item.metadata.colorContrast.bgColor}; color: \${item.metadata.colorContrast.fgColor};">
                  Lorem ipsum dolor sit amet
                </div>
                <div style="font-size: 14px; color: #475569; flex: 1; min-width: 250px;">
                  <p style="margin: 0 0 8px 0; font-size: 12px; color: #1e293b;"><strong>Ejemplo visual:</strong> Muestra de los colores que fallaron el ratio de contraste.</p>
                  <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; font-size: 12px;">
                    <div><strong>Texto:</strong> <span style="font-family: monospace; background-color: #fff; border: 1px solid #e2e8f0; padding: 0 4px; border-radius: 4px;">\${item.metadata.colorContrast.fgColor}</span></div>
                    <div><strong>Fondo:</strong> <span style="font-family: monospace; background-color: #fff; border: 1px solid #e2e8f0; padding: 0 4px; border-radius: 4px;">\${item.metadata.colorContrast.bgColor}</span></div>
                    <div><strong>Ratio actual:</strong> <span style="color: #dc2626; font-weight: 600;">\${item.metadata.colorContrast.contrastRatio}</span></div>
                    <div><strong>Esperado:</strong> <span style="color: #16a34a; font-weight: 600;">\${item.metadata.colorContrast.expectedContrastRatio}</span></div>
                  </div>
                </div>
              </div>
            \` : ''}

            \${item.screenshotPath ? \`
              <div>
                <a href="javascript:void(0)" onclick="openModal('\${item.screenshotPath}')" class="evidence-btn">📷 Ver Evidencia Fotográfica</a>
              </div>
            \` : ''}
          </div>
        \`;
      }).join('');
    }

    function escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function linkify(str) {
      if (!str) return '';
      return str.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" style="color: #0369a1; text-decoration: underline; font-weight: 500;">$1</a>');
    }

    function applyFilters() {
      const search = document.getElementById('searchInput').value.toLowerCase();
      const status = document.getElementById('statusFilter').value;
      const category = document.getElementById('categoryFilter').value;
      const severity = document.getElementById('severityFilter').value;
      const url = document.getElementById('urlFilter').value;

      const filtered = allResults.filter(r => {
        if (status && r.status !== status) return false;
        if (category && r.category !== category) return false;
        if (severity && r.severity !== severity) return false;
        if (url && r.url !== url) return false;
        if (search) {
          const content = ((r.message || '') + (r.selector || '') + (r.name || '') + (r.wcag || '') + (r.ruleId || '')).toLowerCase();
          if (!content.includes(search)) return false;
        }
        return true;
      });

      renderResults(filtered);
    }

    document.getElementById('searchInput').addEventListener('input', applyFilters);
    document.getElementById('statusFilter').addEventListener('change', applyFilters);
    document.getElementById('categoryFilter').addEventListener('change', applyFilters);
    document.getElementById('severityFilter').addEventListener('change', applyFilters);
    document.getElementById('urlFilter').addEventListener('change', applyFilters);

    function openModal(imgSrc) {
      document.getElementById('modalImg').src = imgSrc;
      document.getElementById('evidenceModal').classList.add('active');
    }
    function closeModal() {
      document.getElementById('evidenceModal').classList.remove('active');
    }
    document.getElementById('evidenceModal').addEventListener('click', function(e) {
      if (e.target === this) closeModal();
    });

    // Render inicial
    renderResults(allResults);
  </script>
</body>
</html>`;

    fs.writeFileSync(filePath, htmlContent, "utf-8");
    return filePath;
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
}
