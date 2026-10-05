import { useState, useMemo } from "react";
import {
  FileText,
  Sheet,
  RotateCcw,
  Search,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ExternalLink,
  Code2,
  Lightbulb,
  Image as ImageIcon,
  Palette,
} from "lucide-react";
import type { AuditResult, AuditSessionStatus, AuditStatus, AuditSeverity } from "../types";
import {
  categoryLabel,
  categoryIcon,
  statusColor,
  statusBg,
  formatDuration,
  severityColor,
} from "../lib/utils";
import { STATUS_LABELS, SEVERITY_LABELS } from "../types";

interface ResultsPanelProps {
  results: AuditResult[];
  sessionStatus: AuditSessionStatus | null;
  /** Si se omiten (modo reporte estático), no se muestran los botones de acción */
  onNewAudit?: () => void;
  onDownloadHtml?: () => void;
  onDownloadExcel?: () => void;
}

const STATUS_ORDER: AuditStatus[] = ["failed", "error", "warning", "passed", "not-applicable"];

const STATUS_ICON = {
  passed: CheckCircle2,
  failed: XCircle,
  warning: AlertTriangle,
  error: AlertCircle,
  "not-applicable": CheckCircle2,
} as const;

function renderWithLinks(text: string) {
  if (!text) return null;
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  return parts.map((part, i) =>
    urlRegex.test(part) ? (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="text-accent-600 hover:underline font-medium break-all">
        {part}
      </a>
    ) : (
      part
    )
  );
}

// ── Stat card ───────────────────────────────────────────────────────────────
function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div
      className="card p-4 text-center"
      style={{ borderTop: `3px solid ${color}` }}
    >
      <div className="text-3xl font-bold" style={{ color }}>
        {value}
      </div>
      <div className="text-xs text-neutral-500 font-medium mt-0.5 uppercase tracking-wide">
        {label}
      </div>
    </div>
  );
}

// ── Category progress bar ───────────────────────────────────────────────────
function CategoryBar({ cat, results }: { cat: string; results: AuditResult[] }) {
  const catR = results.filter((r) => r.category === cat);
  const passed = catR.filter((r) => r.status === "passed" || r.status === "not-applicable").length;
  const pct = catR.length > 0 ? Math.round((passed / catR.length) * 100) : 100;
  const barColor = pct >= 90 ? "#16a34a" : pct >= 70 ? "#f59e0b" : "#dc2626";

  return (
    <div className="space-y-1">
      <div className="flex justify-between text-xs">
        <span className="text-neutral-600 font-medium flex items-center gap-1">
          <span>{categoryIcon(cat)}</span>
          {categoryLabel(cat)}
        </span>
        <span className="text-neutral-400">
          {pct}% ({passed}/{catR.length})
        </span>
      </div>
      <div className="h-1.5 bg-neutral-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>
    </div>
  );
}

// ── Individual result card ──────────────────────────────────────────────────
function ResultCard({ result }: { result: AuditResult }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = STATUS_ICON[result.status] ?? AlertCircle;
  const hasDetails =
    result.selector ||
    result.htmlSnippet ||
    result.expected ||
    result.actual ||
    result.wcag ||
    result.recommendation ||
    result.screenshotPath?.startsWith("data:") ||
    (result.metadata && Object.keys(result.metadata).length > 0);

  return (
    <article
      className="card overflow-hidden animate-fade-in"
      style={{ borderLeft: `4px solid ${statusColor(result.status)}` }}
      aria-label={`Resultado: ${result.name}`}
    >
      {/* Header row */}
      <div className="p-4">
        <div className="flex items-start gap-3">
          <Icon
            className="w-5 h-5 mt-0.5 flex-shrink-0"
            style={{ color: statusColor(result.status) }}
          />
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              {/* Status badge */}
              <span
                className="text-xs font-semibold px-2 py-0.5 rounded-full"
                style={{
                  background: statusBg(result.status),
                  color: statusColor(result.status),
                }}
              >
                {STATUS_LABELS[result.status] ?? result.status}
              </span>

              {/* Severity */}
              <span
                className="text-xs font-medium px-2 py-0.5 rounded-full border"
                style={{
                  color: severityColor(result.severity),
                  borderColor: `${severityColor(result.severity)}40`,
                  background: `${severityColor(result.severity)}12`,
                }}
              >
                {SEVERITY_LABELS[result.severity] ?? result.severity}
              </span>

              {/* Viewport */}
              {result.viewport && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-500 capitalize">
                  {result.viewport}
                </span>
              )}

              {/* WCAG */}
              {result.wcag && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-accent-50 text-accent-700 font-mono">
                  {result.wcag}
                </span>
              )}

              {/* Category */}
              <span className="text-xs text-neutral-400">
                {categoryIcon(result.category)} {categoryLabel(result.category)}
              </span>
            </div>

            <h3 className="text-sm font-semibold text-neutral-800">{result.name}</h3>
            <p className="text-sm text-neutral-600 mt-0.5 leading-relaxed">{result.message}</p>

            {/* URL */}
            <a
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-accent-600 hover:text-accent-800 mt-1.5 transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              {result.url}
            </a>
          </div>

          {hasDetails && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="text-neutral-400 hover:text-neutral-600 p-1 rounded transition-colors flex-shrink-0"
              aria-expanded={expanded}
              aria-label={expanded ? "Ocultar detalles" : "Ver detalles"}
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Expanded details */}
      {expanded && hasDetails && (
        <div className="border-t border-neutral-100 px-4 py-3 bg-neutral-50 space-y-3 animate-fade-in">
          {(result.expected || result.actual) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {result.expected && (
                <div>
                  <div className="text-xs font-medium text-neutral-500 mb-1">Esperado</div>
                  <div className="text-xs text-neutral-700 bg-white rounded px-2 py-1.5 border border-neutral-200">
                    {result.expected}
                  </div>
                </div>
              )}
              {result.actual && (
                <div>
                  <div className="text-xs font-medium text-neutral-500 mb-1">Detectado</div>
                  <div className="text-xs text-neutral-700 bg-white rounded px-2 py-1.5 border border-neutral-200">
                    {result.actual}
                  </div>
                </div>
              )}
            </div>
          )}

          {result.selector && (
            <div>
              <div className="text-xs font-medium text-neutral-500 mb-1 flex items-center gap-1">
                <Code2 className="w-3.5 h-3.5" />
                Selector
              </div>
              <code className="text-xs bg-neutral-900 text-emerald-400 rounded px-2 py-1.5 block overflow-x-auto">
                {result.selector}
              </code>
            </div>
          )}

          {result.htmlSnippet && (
            <div>
              <div className="text-xs font-medium text-neutral-500 mb-1 flex items-center gap-1">
                <Code2 className="w-3.5 h-3.5" />
                HTML Original
              </div>
              <pre className="text-xs bg-neutral-900 text-sky-300 rounded px-3 py-2.5 overflow-x-auto whitespace-pre-wrap break-all shadow-inner">
                {result.htmlSnippet}
              </pre>
            </div>
          )}

          {/* ── Metadata context rendering ── */}
          {result.metadata && Object.keys(result.metadata).length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
              {/* Image specific preview */}
              {typeof result.metadata.imageUrl === "string" && result.metadata.imageUrl && (
                <div className="col-span-full">
                  <div className="text-xs font-medium text-neutral-500 mb-1 flex items-center gap-1">
                    <ImageIcon className="w-3.5 h-3.5" />
                    Imagen detectada
                  </div>
                  <div className="flex items-center gap-3 bg-white p-2 rounded-lg border border-neutral-200">
                    <img 
                      src={result.metadata.imageUrl} 
                      alt="Detectada" 
                      className="w-12 h-12 object-cover rounded shadow-sm border border-neutral-100"
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                    <div className="flex-1 min-w-0">
                      <a 
                        href={result.metadata.imageUrl} 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        className="text-xs font-medium text-accent-600 hover:text-accent-800 hover:underline truncate block"
                      >
                        {result.metadata.imageUrl}
                      </a>
                      <span className="text-[10px] text-neutral-400 block mt-0.5">Clic para abrir en nueva pestaña</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Color specific preview */}
              {typeof result.metadata.detectedHex === "string" && result.metadata.detectedHex && (
                <div>
                  <div className="text-xs font-medium text-neutral-500 mb-1 flex items-center gap-1">
                    <Palette className="w-3.5 h-3.5" />
                    Color analizado
                  </div>
                  <div className="flex items-center gap-2 bg-white px-2 py-1.5 rounded border border-neutral-200">
                    <div 
                      className="w-5 h-5 rounded-full border border-neutral-200 shadow-sm"
                      style={{ backgroundColor: result.metadata.detectedHex }}
                    />
                    <code className="text-xs font-mono font-medium text-neutral-700">
                      {result.metadata.detectedHex}
                    </code>
                  </div>
                </div>
              )}

              {/* Other metadata generic fallback */}
              {Object.entries(result.metadata).map(([key, val]) => {
                if (key === "imageUrl" || key === "detectedHex" || key === "colorContrast") return null;
                return (
                  <div key={key}>
                    <div className="text-xs font-medium text-neutral-500 mb-1 capitalize">
                      {key.replace(/([A-Z])/g, ' $1').trim()}
                    </div>
                    <div className="text-xs text-neutral-700 bg-white rounded px-2 py-1.5 border border-neutral-200 truncate">
                      {String(val)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {result.recommendation && (
            <div className="flex items-start gap-2 bg-accent-50 border border-accent-100 rounded-lg px-3 py-2.5">
              <Lightbulb className="w-4 h-4 text-accent-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-accent-800 leading-relaxed">{renderWithLinks(result.recommendation)}</p>
            </div>
          )}

          {/* Evidencia fotográfica (solo disponible cuando viene embebida, p.ej. en el reporte descargado) */}
          {result.screenshotPath?.startsWith("data:") && (
            <div>
              <div className="text-xs font-medium text-neutral-500 mb-1 flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5" />
                Evidencia
              </div>
              <a href={result.screenshotPath} target="_blank" rel="noopener noreferrer">
                <img
                  src={result.screenshotPath}
                  alt={`Captura de evidencia: ${result.name}`}
                  className="max-h-64 rounded-lg border border-neutral-200 shadow-sm"
                />
              </a>
            </div>
          )}

        </div>
      )}
      
      {Boolean(result.metadata?.colorContrast) && (() => {
        const cc = result.metadata!.colorContrast as { fgColor: string, bgColor: string, contrastRatio: number, expectedContrastRatio: number };
        return (
          <div className="mt-4 p-4 border border-neutral-200 rounded-lg bg-neutral-50 shadow-sm flex flex-col sm:flex-row gap-4 items-center">
            <div
              className="w-full sm:w-64 h-24 rounded-md flex items-center justify-center font-sans font-medium text-center shadow-inner border border-neutral-200 p-2"
              style={{
                backgroundColor: cc.bgColor,
                color: cc.fgColor,
              }}
            >
                Lorem ipsum dolor sit amet
              </div>
              <div className="text-sm text-neutral-600 flex-1">
                <p className="mb-2 text-neutral-800 text-xs"><strong>Ejemplo visual:</strong> Muestra de los colores que fallaron el ratio de contraste.</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                <div><strong>Texto:</strong> <span className="font-mono bg-white border border-neutral-200 px-1 rounded">{cc.fgColor}</span></div>
                <div><strong>Fondo:</strong> <span className="font-mono bg-white border border-neutral-200 px-1 rounded">{cc.bgColor}</span></div>
                <div><strong>Ratio actual:</strong> <span className="text-danger-600 font-semibold">{cc.contrastRatio}</span></div>
                <div><strong>Esperado:</strong> <span className="text-success-600 font-semibold">{cc.expectedContrastRatio}</span></div>
              </div>
            </div>
          </div>
        );
      })()}
    </article>
  );
}

// ── Main Results Panel ──────────────────────────────────────────────────────
export function ResultsPanel({
  results,
  sessionStatus,
  onNewAudit,
  onDownloadHtml,
  onDownloadExcel,
}: ResultsPanelProps) {
  const [searchText, setSearchText] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [filterCategory, setFilterCategory] = useState<string>("");
  const [filterSeverity, setFilterSeverity] = useState<string>("");
  const [filterUrl, setFilterUrl] = useState<string>("");
  const [filterViewport, setFilterViewport] = useState<string>("");

  const isError = sessionStatus?.status === "error";

  // Summary stats
  const stats = useMemo(
    () => ({
      total: results.length,
      passed: results.filter((r) => r.status === "passed" || r.status === "not-applicable").length,
      failed: results.filter((r) => r.status === "failed").length,
      warnings: results.filter((r) => r.status === "warning").length,
      errors: results.filter((r) => r.status === "error").length,
    }),
    [results]
  );

  const categories = useMemo(
    () => Array.from(new Set(results.map((r) => r.category))).sort(),
    [results]
  );
  const urls = useMemo(() => Array.from(new Set(results.map((r) => r.url))), [results]);
  const viewports = useMemo(
    () => Array.from(new Set(results.map((r) => r.viewport).filter(Boolean))),
    [results]
  );

  // Filtered + sorted results
  const filtered = useMemo(() => {
    const q = searchText.toLowerCase();
    return results
      .filter((r) => {
        if (filterStatus && r.status !== filterStatus) return false;
        if (filterCategory && r.category !== filterCategory) return false;
        if (filterSeverity && r.severity !== filterSeverity) return false;
        if (filterUrl && r.url !== filterUrl) return false;
        if (filterViewport && r.viewport !== filterViewport) return false;
        if (q) {
          const hay = [r.message, r.name, r.selector, r.wcag, r.ruleId]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)
      );
  }, [results, searchText, filterStatus, filterCategory, filterSeverity, filterUrl, filterViewport]);

  const hasFilters =
    searchText || filterStatus || filterCategory || filterSeverity || filterUrl || filterViewport;

  const clearFilters = () => {
    setSearchText("");
    setFilterStatus("");
    setFilterCategory("");
    setFilterSeverity("");
    setFilterUrl("");
    setFilterViewport("");
  };

  return (
    <div className="space-y-6">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-neutral-900">
            Resultados de auditoría
          </h1>
          <p className="text-sm text-neutral-500 mt-0.5">
            {isError
              ? `Error: ${sessionStatus?.error ?? "Fallo desconocido"}`
              : `${stats.total} pruebas ejecutadas · ${formatDuration(sessionStatus?.durationMs)}`}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {!isError && onDownloadHtml && onDownloadExcel && (
            <>
              <button
                onClick={onDownloadHtml}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50 hover:border-neutral-300 transition-all shadow-sm"
                id="download-html-btn"
              >
                <FileText className="w-4 h-4 text-accent-500" />
                Descargar HTML
              </button>
              <button
                onClick={onDownloadExcel}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-white border border-neutral-200 text-neutral-700 hover:bg-neutral-50 hover:border-neutral-300 transition-all shadow-sm"
                id="download-excel-btn"
              >
                <Sheet className="w-4 h-4 text-success-500" />
                Descargar Excel
              </button>
            </>
          )}
          {onNewAudit && (
            <button
              onClick={onNewAudit}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold bg-accent-600 text-white hover:bg-accent-700 transition-all shadow-sm"
              id="new-audit-btn"
            >
              <RotateCcw className="w-4 h-4" />
              Nueva auditoría
            </button>
          )}
        </div>
      </div>

      {/* Error state */}
      {isError && (
        <div className="card p-6 border-danger-200 bg-danger-50 text-center">
          <XCircle className="w-10 h-10 text-danger-500 mx-auto mb-3" />
          <h2 className="font-semibold text-danger-800 mb-1">La auditoría encontró un error</h2>
          <p className="text-sm text-danger-600">{sessionStatus?.error}</p>
        </div>
      )}

      {/* Stats cards */}
      {!isError && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label="Superadas" value={stats.passed} color="#16a34a" />
            <StatCard label="Fallidas" value={stats.failed} color="#dc2626" />
            <StatCard label="Advertencias" value={stats.warnings} color="#d97706" />
            <StatCard label="Errores técnicos" value={stats.errors} color="#be123c" />
          </div>

          {/* Category compliance */}
          {categories.length > 0 && (
            <div className="card p-5">
              <h2 className="text-sm font-semibold text-neutral-700 mb-4">
                Cumplimiento por categoría
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {categories.map((cat) => (
                  <CategoryBar key={cat} cat={cat} results={results} />
                ))}
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="card p-4">
            <div className="flex flex-wrap gap-2 items-center">
              {/* Search */}
              <div className="relative flex-1 min-w-48">
                <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  id="results-search"
                  placeholder="Buscar por regla, selector, mensaje…"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 placeholder-neutral-400"
                />
              </div>

              {/* Status */}
              <select
                id="filter-status"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white text-neutral-700"
              >
                <option value="">Todos los estados</option>
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>

              {/* Category */}
              <select
                id="filter-category"
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white text-neutral-700"
              >
                <option value="">Todas las categorías</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {categoryLabel(c)}
                  </option>
                ))}
              </select>

              {/* Severity */}
              <select
                id="filter-severity"
                value={filterSeverity}
                onChange={(e) => setFilterSeverity(e.target.value)}
                className="px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white text-neutral-700"
              >
                <option value="">Todas las severidades</option>
                {(["critical", "high", "medium", "low", "info"] as AuditSeverity[]).map((s) => (
                  <option key={s} value={s}>
                    {SEVERITY_LABELS[s]}
                  </option>
                ))}
              </select>

              {/* URL */}
              {urls.length > 1 && (
                <select
                  id="filter-url"
                  value={filterUrl}
                  onChange={(e) => setFilterUrl(e.target.value)}
                  className="px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white text-neutral-700 max-w-48 truncate"
                >
                  <option value="">Todas las URLs</option>
                  {urls.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              )}

              {/* Viewport */}
              {viewports.length > 1 && (
                <select
                  id="filter-viewport"
                  value={filterViewport}
                  onChange={(e) => setFilterViewport(e.target.value)}
                  className="px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white text-neutral-700"
                >
                  <option value="">Todos los viewports</option>
                  {viewports.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              )}

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs text-neutral-500 hover:text-neutral-700 px-2 py-1.5 rounded transition-colors"
                >
                  Limpiar filtros
                </button>
              )}
            </div>

            <div className="mt-3 text-xs text-neutral-400">
              Mostrando{" "}
              <strong className="text-neutral-600">{filtered.length}</strong> de{" "}
              <strong className="text-neutral-600">{results.length}</strong> resultados
            </div>
          </div>

          {/* Results list */}
          <div className="space-y-3" role="list" aria-label="Listado de resultados">
            {filtered.length === 0 ? (
              <div className="card p-10 text-center text-neutral-400">
                <Search className="w-8 h-8 mx-auto mb-3 opacity-40" />
                <p className="text-sm">No se encontraron resultados con los filtros seleccionados.</p>
                <button
                  onClick={clearFilters}
                  className="mt-2 text-xs text-accent-600 hover:text-accent-800 font-medium"
                >
                  Limpiar filtros
                </button>
              </div>
            ) : (
              filtered.map((r, i) => (
                <div key={`${r.ruleId}-${r.url}-${r.viewport}-${i}`} role="listitem">
                  <ResultCard result={r} />
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
