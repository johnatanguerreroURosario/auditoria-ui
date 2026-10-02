import { useState, useCallback } from "react";
import {
  Plus,
  Trash2,
  Globe,
  PlayCircle,
  AlertCircle,
  Loader2,
  Settings2,
  Monitor,
  Smartphone,
  Tablet,
  EyeOff,
  ChevronDown,
  ChevronUp,
  X,
} from "lucide-react";
import type { RuleDescriptor, RulesToggleConfig, UrlTarget, ViewportConfig } from "../types";
import type { StartAuditParams } from "../api";
import { cn, categoryLabel, categoryIcon } from "../lib/utils";

interface AuditSetupPanelProps {
  availableRules: RuleDescriptor[];
  rulesLoading: boolean;
  rulesError: string | null;
  onStart: (params: StartAuditParams) => Promise<void>;
  startError: string | null;
}

const DEFAULT_VIEWPORTS: ViewportConfig[] = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
];

const VIEWPORT_ICONS = {
  desktop: Monitor,
  tablet: Tablet,
  mobile: Smartphone,
};

const RULE_CATEGORY_MAP: Record<string, Record<string, boolean>> = {
  accessibility: { axe: true, altText: true, headings: true, keyboard: true },
  typography: { fontFamily: true, fontSize: true },
  responsive: { horizontalOverflow: true },
  images: { maxSize: true, format: true },
  interaction: { menus: true, links: true, buttons: true },
  visualIdentity: { colors: true, fonts: true },
};

function buildRulesConfig(categories: Record<string, boolean>): RulesToggleConfig {
  const config: RulesToggleConfig = {};
  for (const [cat, enabled] of Object.entries(categories)) {
    if (enabled && RULE_CATEGORY_MAP[cat]) {
      (config as Record<string, Record<string, boolean>>)[cat] = Object.fromEntries(
        Object.keys(RULE_CATEGORY_MAP[cat]).map((k) => [k, true])
      );
    } else {
      (config as Record<string, Record<string, boolean>>)[cat] = Object.fromEntries(
        Object.keys(RULE_CATEGORY_MAP[cat] ?? {}).map((k) => [k, false])
      );
    }
  }
  return config;
}

export function AuditSetupPanel({
  availableRules,
  rulesLoading,
  rulesError,
  onStart,
  startError,
}: AuditSetupPanelProps) {
  const [projectName, setProjectName] = useState("");
  const [urls, setUrls] = useState<UrlTarget[]>([{ url: "", name: "", type: "general" }]);
  const [selectedViewports, setSelectedViewports] = useState<Record<string, boolean>>({
    desktop: true,
    tablet: false,
    mobile: true,
  });
  const [selectedCategories, setSelectedCategories] = useState<Record<string, boolean>>(
    Object.fromEntries(Object.keys(RULE_CATEGORY_MAP).map((k) => [k, true]))
  );
  const [submitting, setSubmitting] = useState(false);

  // ── Exclusiones ──────────────────────────────────────────────────────────
  /** Selectores globales ingresados en la UI (uno por línea / por chip) */
  const [exclusionLines, setExclusionLines] = useState<string[]>([
    ".header__top",
    ".header__sticky",
    ".footer__top",
    ".footer__center",
    ".footer__bottom",
  ]);
  const [exclusionInput, setExclusionInput] = useState("");
  const [exclusionsOpen, setExclusionsOpen] = useState(false);

  const addExclusion = () => {
    const trimmed = exclusionInput.trim();
    if (!trimmed || exclusionLines.includes(trimmed)) return;
    setExclusionLines((prev) => [...prev, trimmed]);
    setExclusionInput("");
  };

  const removeExclusion = (i: number) =>
    setExclusionLines((prev) => prev.filter((_, idx) => idx !== i));

  const handleExclusionKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); addExclusion(); }
  };

  const categories = Array.from(new Set(availableRules.map((r) => r.category)));
  void categories;

  const addUrl = () => setUrls((prev) => [...prev, { url: "", name: "", type: "general" }]);
  const removeUrl = (i: number) => setUrls((prev) => prev.filter((_, idx) => idx !== i));
  const updateUrl = (i: number, field: keyof UrlTarget, value: string) => {
    setUrls((prev) => prev.map((u, idx) => (idx === i ? { ...u, [field]: value } : u)));
  };

  const toggleViewport = (name: string) => {
    setSelectedViewports((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const toggleAllCategories = (val: boolean) => {
    setSelectedCategories(Object.fromEntries(Object.keys(RULE_CATEGORY_MAP).map((k) => [k, val])));
  };

  const validUrls = urls.filter((u) => u.url.trim() !== "");
  const activeViewports = DEFAULT_VIEWPORTS.filter((v) => selectedViewports[v.name]);
  const canStart =
    validUrls.length > 0 &&
    activeViewports.length > 0 &&
    Object.values(selectedCategories).some(Boolean);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!canStart || submitting) return;
      setSubmitting(true);
      try {
        await onStart({
          projectName: projectName || "Auditoría desde UI",
          urls: validUrls,
          viewports: activeViewports,
          rules: buildRulesConfig(selectedCategories),
          exclusions: {
            global: exclusionLines.filter((s) => s.trim()),
          },
        });
      } finally {
        setSubmitting(false);
      }
    },
    [canStart, submitting, onStart, projectName, validUrls, activeViewports, selectedCategories, exclusionLines]
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-3xl mx-auto">
      {/* Hero intro */}
      <div className="text-center pb-2">
        <h1 className="text-2xl font-bold text-neutral-900 mb-1">
          Configura tu auditoría
        </h1>
        <p className="text-neutral-500 text-sm">
          Ingresa las URLs a analizar, selecciona viewports y activa las pruebas que necesitas.
        </p>
      </div>

      {/* Project name */}
      <div className="card p-5">
        <label className="block text-sm font-medium text-neutral-700 mb-1.5" htmlFor="project-name">
          Nombre del proyecto <span className="text-neutral-400 font-normal">(opcional)</span>
        </label>
        <input
          id="project-name"
          type="text"
          placeholder="Ej: Portal Institucional UROSARIO"
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          className="w-full px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 focus:border-transparent transition-all placeholder-neutral-400"
        />
      </div>

      {/* URLs */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-semibold text-neutral-800 flex items-center gap-2">
              <Globe className="w-4 h-4 text-accent-500" />
              URLs a auditar
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Agrega una o varias páginas web
            </p>
          </div>
          <button
            type="button"
            onClick={addUrl}
            className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg bg-accent-50 text-accent-700 hover:bg-accent-100 transition-colors border border-accent-200"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar URL
          </button>
        </div>

        <div className="space-y-3">
          {urls.map((u, i) => (
            <div
              key={i}
              className="flex gap-2 items-start animate-slide-in"
            >
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="url"
                  placeholder="https://ejemplo.com"
                  value={u.url}
                  onChange={(e) => updateUrl(i, "url", e.target.value)}
                  required={i === 0}
                  className="sm:col-span-2 px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 focus:border-transparent transition-all placeholder-neutral-400"
                  id={`url-input-${i}`}
                />
                <input
                  type="text"
                  placeholder="Nombre (opcional)"
                  value={u.name ?? ""}
                  onChange={(e) => updateUrl(i, "name", e.target.value)}
                  className="px-3 py-2 text-sm border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 focus:border-transparent transition-all placeholder-neutral-400"
                />
              </div>
              {urls.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeUrl(i)}
                  className="p-2 text-neutral-400 hover:text-danger-500 hover:bg-danger-50 rounded-lg transition-all"
                  aria-label="Eliminar URL"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Viewports */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-neutral-800 flex items-center gap-2 mb-3">
          <Monitor className="w-4 h-4 text-accent-500" />
          Viewports
        </h2>
        <div className="flex flex-wrap gap-2">
          {DEFAULT_VIEWPORTS.map((vp) => {
            const Icon = VIEWPORT_ICONS[vp.name as keyof typeof VIEWPORT_ICONS] ?? Monitor;
            const active = selectedViewports[vp.name];
            return (
              <button
                key={vp.name}
                type="button"
                onClick={() => toggleViewport(vp.name)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-all",
                  active
                    ? "bg-accent-600 text-white border-accent-600 shadow-sm"
                    : "bg-white text-neutral-600 border-neutral-200 hover:border-accent-300 hover:text-accent-700"
                )}
                id={`viewport-${vp.name}`}
              >
                <Icon className="w-4 h-4" />
                <span className="capitalize">{vp.name}</span>
                <span className={cn("text-xs", active ? "text-accent-200" : "text-neutral-400")}>
                  {vp.width}×{vp.height}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Categories / Rules */}
      <div className="card p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-neutral-800 flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-accent-500" />
            Pruebas a ejecutar
          </h2>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => toggleAllCategories(true)}
              className="text-xs text-accent-600 hover:text-accent-800 font-medium"
            >
              Todas
            </button>
            <span className="text-neutral-300">|</span>
            <button
              type="button"
              onClick={() => toggleAllCategories(false)}
              className="text-xs text-neutral-500 hover:text-neutral-700 font-medium"
            >
              Ninguna
            </button>
          </div>
        </div>

        {rulesLoading ? (
          <div className="flex items-center gap-2 text-sm text-neutral-500 py-4">
            <Loader2 className="w-4 h-4 animate-spin-slow" />
            Cargando catálogo de reglas…
          </div>
        ) : rulesError ? (
          <div className="flex items-center gap-2 text-sm text-warning-600 bg-warning-50 px-3 py-2 rounded-lg">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>
              No se pudo conectar con el servidor de auditorías.{" "}
              <span className="text-neutral-500">Asegúrate de que el servidor API esté corriendo.</span>
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Object.keys(RULE_CATEGORY_MAP).map((cat) => {
              const active = selectedCategories[cat];
              const ruleCount = availableRules.filter((r) => r.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg border text-left transition-all group",
                    active
                      ? "border-accent-200 bg-accent-50"
                      : "border-neutral-200 bg-white hover:border-neutral-300"
                  )}
                  id={`cat-${cat}`}
                >
                  <div
                    className={cn(
                      "w-8 h-8 rounded-md flex items-center justify-center text-sm flex-shrink-0 transition-colors",
                      active ? "bg-accent-600 text-white" : "bg-neutral-100 text-neutral-500 group-hover:bg-neutral-200"
                    )}
                  >
                    {categoryIcon(cat)}
                  </div>
                  <div className="min-w-0">
                    <div className={cn("text-sm font-medium", active ? "text-accent-800" : "text-neutral-700")}>
                      {categoryLabel(cat)}
                    </div>
                    {ruleCount > 0 && (
                      <div className="text-xs text-neutral-400">{ruleCount} regla{ruleCount !== 1 ? "s" : ""}</div>
                    )}
                  </div>
                  <div className="ml-auto">
                    <div
                      className={cn(
                        "w-4 h-4 rounded border-2 flex items-center justify-center transition-all",
                        active ? "bg-accent-600 border-accent-600" : "border-neutral-300"
                      )}
                    >
                      {active && (
                        <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 10">
                          <path d="M1.5 5L4 7.5L8.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Exclusiones de selectores ──────────────────────────────────── */}
      <div className="card overflow-hidden">
        {/* Header colapsable */}
        <button
          type="button"
          onClick={() => setExclusionsOpen((v) => !v)}
          className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-neutral-50 transition-colors"
          id="exclusions-toggle-btn"
          aria-expanded={exclusionsOpen}
        >
          <div className="flex items-center gap-2">
            <EyeOff className="w-4 h-4 text-accent-500" />
            <div>
              <span className="text-sm font-semibold text-neutral-800">
                Selectores a omitir
              </span>
              <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-500 font-medium">
                {exclusionLines.filter((s) => s.trim()).length} activos
              </span>
            </div>
          </div>
          {exclusionsOpen
            ? <ChevronUp className="w-4 h-4 text-neutral-400" />
            : <ChevronDown className="w-4 h-4 text-neutral-400" />
          }
        </button>

        {/* Contenido expandido */}
        {exclusionsOpen && (
          <div className="px-5 pb-5 border-t border-neutral-100 pt-4 animate-fade-in">
            <p className="text-xs text-neutral-500 mb-3 leading-relaxed">
              Los selectores listados aquí serán ignorados por <strong>todas</strong> las reglas de auditoría.
              Admite clases CSS (<code className="font-mono bg-neutral-100 px-1 rounded">.header__top</code>),
              IDs (<code className="font-mono bg-neutral-100 px-1 rounded">#banner</code>),
              etiquetas HTML (<code className="font-mono bg-neutral-100 px-1 rounded">iframe</code>) y
              selectores compuestos (<code className="font-mono bg-neutral-100 px-1 rounded">.footer &gt; p</code>).
            </p>

            {/* Chips de exclusiones activas */}
            {exclusionLines.filter((s) => s.trim()).length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {exclusionLines.filter((s) => s.trim()).map((sel, i) => (
                  <span
                    key={i}
                    className="flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-full bg-neutral-100 text-neutral-700 border border-neutral-200"
                  >
                    {sel}
                    <button
                      type="button"
                      onClick={() => removeExclusion(exclusionLines.indexOf(sel))}
                      className="text-neutral-400 hover:text-danger-500 transition-colors"
                      aria-label={`Eliminar exclusión ${sel}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Input para agregar */}
            <div className="flex gap-2">
              <input
                id="exclusion-input"
                type="text"
                placeholder=".mi-clase, #mi-id, footer, .header > nav…"
                value={exclusionInput}
                onChange={(e) => setExclusionInput(e.target.value)}
                onKeyDown={handleExclusionKeyDown}
                className="flex-1 px-3 py-2 text-sm font-mono border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 focus:border-transparent transition-all placeholder-neutral-300"
              />
              <button
                type="button"
                onClick={addExclusion}
                disabled={!exclusionInput.trim()}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                  exclusionInput.trim()
                    ? "bg-accent-50 text-accent-700 hover:bg-accent-100 border border-accent-200"
                    : "bg-neutral-100 text-neutral-400 border border-neutral-200 cursor-not-allowed"
                )}
                id="add-exclusion-btn"
              >
                <Plus className="w-4 h-4" />
                Agregar
              </button>
            </div>
            <p className="text-xs text-neutral-400 mt-2">
              Pulsa <kbd className="px-1.5 py-0.5 bg-neutral-100 rounded border border-neutral-200 font-sans">Enter</kbd> para agregar rápidamente.
              Estos selectores se fusionarán con los definidos en <code className="font-mono">config/exclusions.yaml</code>.
            </p>
          </div>
        )}
      </div>

      {/* Error display */}
      {startError && (
        <div className="flex items-start gap-3 px-4 py-3 bg-danger-50 border border-danger-200 rounded-lg text-sm text-danger-700 animate-fade-in">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>
            <strong className="block">No se pudo iniciar la auditoría</strong>
            <span className="text-danger-600">{startError}</span>
          </div>
        </div>
      )}

      {/* Submit */}
      <div className="flex justify-end pb-8">
        <button
          type="submit"
          disabled={!canStart || submitting}
          className={cn(
            "flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-semibold transition-all shadow-md",
            canStart && !submitting
              ? "bg-accent-600 text-white hover:bg-accent-700 hover:shadow-lg active:scale-95"
              : "bg-neutral-200 text-neutral-400 cursor-not-allowed"
          )}
          id="start-audit-btn"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin-slow" />
              Iniciando…
            </>
          ) : (
            <>
              <PlayCircle className="w-4 h-4" />
              Ejecutar auditoría
            </>
          )}
        </button>
      </div>
    </form>
  );
}
