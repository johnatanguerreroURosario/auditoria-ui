import { useState, useCallback, useEffect } from "react";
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
  RotateCcw,
  Palette,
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
  typography: { fontFamily: true, fontSize: true },
  responsive: { horizontalOverflow: true },
  images: { maxSize: true, format: true },
  interaction: { menus: true, links: true },
  visualIdentity: { colors: true },
};

const RULE_ID_TO_CONFIG_KEY: Record<string, string> = {
  "typography.font-family": "fontFamily",
  "typography.font-size": "fontSize",
  "responsive.horizontal-overflow": "horizontalOverflow",
  "images.max-size": "maxSize",
  "images.format": "format",
  "interaction.menus": "menus",
  "interaction.links": "links",
  "visualIdentity.colors": "colors",
};

const DEFAULT_AXE_RULES: Record<string, boolean> = {
  "image-alt": true,
  "color-contrast": true,
  "heading-order": true,
  "page-has-heading-one": true,
  "empty-heading": true,
  "tabindex": true,
  "region": true,
  "button-name": true,
  "link-name": true,
};

const DEFAULT_EXCLUSIONS: string[] = [
  ".header__top",
  ".header__sticky",
  ".header__mobile",
  ".footer__top",
  ".footer__center",
  ".footer__bottom",
  ".eu-cookie-compliance-banner",
  ".widgetArea",
  "#block-chatbottrobbit",
  ".asw-container",
];

function parseValidColor(colorStr: string): string | null {
  const trimmed = colorStr.trim();
  if (!trimmed) return null;

  const hex3 = trimmed.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
  if (hex3) {
    return `#${hex3[1]}${hex3[1]}${hex3[2]}${hex3[2]}${hex3[3]}${hex3[3]}`.toUpperCase();
  }

  const hex6or8 = trimmed.match(/^#([0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?$/);
  if (hex6or8) {
    return `#${hex6or8[1]}`.toUpperCase();
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*(?:0?\.\d+|1(?:\.0+)?|0|\d{1,3}%))?\s*\)$/i
  );
  if (rgbMatch) {
    const rNum = parseInt(rgbMatch[1], 10);
    const gNum = parseInt(rgbMatch[2], 10);
    const bNum = parseInt(rgbMatch[3], 10);
    if (rNum > 255 || gNum > 255 || bNum > 255) return null;
    const r = rNum.toString(16).padStart(2, "0");
    const g = gNum.toString(16).padStart(2, "0");
    const b = bNum.toString(16).padStart(2, "0");
    return `#${r}${g}${b}`.toUpperCase();
  }

  return null;
}

function buildRulesConfig(
  categories: Record<string, Record<string, boolean>>,
  axeRules: Record<string, boolean>
): RulesToggleConfig {
  const clonedCategories = Object.fromEntries(
    Object.entries(categories).map(([cat, rules]) => [cat, { ...rules }])
  );
  return {
    ...(clonedCategories as unknown as RulesToggleConfig),
    accessibility: { axeRules: Object.keys(axeRules).filter((k) => axeRules[k]) },
  };
}

export function AuditSetupPanel({
  availableRules,
  rulesLoading,
  rulesError,
  onStart,
  startError,
}: AuditSetupPanelProps) {
  const [projectName, setProjectName] = useState(() => localStorage.getItem("audit_projectName") || "");
  const [urls, setUrls] = useState<UrlTarget[]>(() => {
    const saved = localStorage.getItem("audit_urls");
    return saved ? JSON.parse(saved) : [{ url: "", name: "", type: "general" }];
  });
  const [selectedViewports, setSelectedViewports] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem("audit_viewports");
    return saved ? JSON.parse(saved) : { desktop: true, tablet: false, mobile: true };
  });
  const [selectedRules, setSelectedRules] = useState<Record<string, Record<string, boolean>>>(() => {
    const saved = localStorage.getItem("audit_selectedRules");
    if (!saved) return JSON.parse(JSON.stringify(RULE_CATEGORY_MAP));
    const parsed = JSON.parse(saved) as Record<string, Record<string, boolean>>;
    return Object.fromEntries(
      Object.entries(RULE_CATEGORY_MAP).map(([cat, defaultRules]) => [
        cat,
        Object.fromEntries(
          Object.keys(defaultRules).map((key) => [
            key,
            parsed[cat] && key in parsed[cat] ? !!parsed[cat][key] : defaultRules[key],
          ])
        ),
      ])
    );
  });

  const [axeSearchQuery, setAxeSearchQuery] = useState("");
  const [selectedAxeRules, setSelectedAxeRules] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem("audit_axeRules");
    if (!saved) return { ...DEFAULT_AXE_RULES };
    const parsed = JSON.parse(saved) as Record<string, boolean>;
    return Object.fromEntries(
      Object.keys(DEFAULT_AXE_RULES).map((key) => [
        key,
        key in parsed ? !!parsed[key] : DEFAULT_AXE_RULES[key],
      ])
    );
  });

  const [submitting, setSubmitting] = useState(false);

  // ── Exclusiones ──────────────────────────────────────────────────────────
  /** Exclusiones por defecto cargadas desde el backend (exclusions.yaml) */
  const [backendExclusions, setBackendExclusions] = useState<string[]>(DEFAULT_EXCLUSIONS);
  /** Selectores globales ingresados en la UI (uno por línea / por chip) */
  const [exclusionLines, setExclusionLines] = useState<string[]>(() => {
    const saved = localStorage.getItem("audit_exclusions");
    return saved ? JSON.parse(saved) : [...DEFAULT_EXCLUSIONS];
  });

  // Sincronizar exclusiones desde el backend (archivo exclusions.yaml) al cargar
  useEffect(() => {
    fetch("/api/exclusions")
      .then((res) => res.json())
      .then((data) => {
        if (data && Array.isArray(data.global)) {
          setBackendExclusions(data.global);
          setExclusionLines((prev) => {
            const current = new Set(prev);
            let changed = false;
            const next = [...prev];
            for (const item of data.global) {
              if (!current.has(item)) {
                next.push(item);
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        }
      })
      .catch((err) => console.error("Error al cargar exclusiones del backend:", err));
  }, []);

  // ── Colores adicionales permitidos ───────────────────────────────────────
  const [additionalColors, setAdditionalColors] = useState<string[]>(() => {
    const saved = localStorage.getItem("audit_additionalColors");
    return saved ? JSON.parse(saved) : [];
  });
  const [colorInput, setColorInput] = useState("");
  const [colorError, setColorError] = useState<string | null>(null);
  const [colorsOpen, setColorsOpen] = useState(false);

  const addColor = () => {
    const trimmed = colorInput.trim();
    if (!trimmed) return;
    const normalized = parseValidColor(trimmed);
    if (!normalized) {
      setColorError("Formato inválido. Usa HEX (#1A73E8), RGB (rgb(26, 115, 232)) o RGBA (rgba(26, 115, 232, 0.8)).");
      return;
    }
    const alreadyExists = additionalColors.some((c) => parseValidColor(c) === normalized);
    if (alreadyExists) {
      setColorError(`El color ${normalized} ya está en la lista.`);
      return;
    }
    setAdditionalColors((prev) => [...prev, trimmed]);
    setColorInput("");
    setColorError(null);
  };

  const removeColor = (i: number) =>
    setAdditionalColors((prev) => prev.filter((_, idx) => idx !== i));

  const handleColorKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addColor();
    }
  };

  // Persistir en localStorage cada que algo cambie
  useEffect(() => {
    localStorage.setItem("audit_projectName", projectName);
    localStorage.setItem("audit_urls", JSON.stringify(urls));
    localStorage.setItem("audit_viewports", JSON.stringify(selectedViewports));
    localStorage.setItem("audit_selectedRules", JSON.stringify(selectedRules));
    localStorage.setItem("audit_axeRules", JSON.stringify(selectedAxeRules));
    localStorage.setItem("audit_exclusions", JSON.stringify(exclusionLines));
    localStorage.setItem("audit_additionalColors", JSON.stringify(additionalColors));
  }, [projectName, urls, selectedViewports, selectedRules, selectedAxeRules, exclusionLines, additionalColors]);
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
    setSelectedRules((prev) => {
      const isAllEnabled = Object.values(prev[cat]).every(Boolean);
      const nextState = !isAllEnabled;
      return {
        ...prev,
        [cat]: Object.fromEntries(Object.keys(prev[cat]).map((k) => [k, nextState])),
      };
    });
  };

  const toggleRule = (cat: string, ruleKey: string) => {
    setSelectedRules((prev) => ({
      ...prev,
      [cat]: {
        ...prev[cat],
        [ruleKey]: !prev[cat][ruleKey],
      },
    }));
  };

  const toggleAxeRule = (ruleId: string) => {
    setSelectedAxeRules((prev) => ({
      ...prev,
      [ruleId]: !prev[ruleId],
    }));
  };

  const toggleAllAxeRules = (val: boolean) => {
    const next: Record<string, boolean> = {};
    availableRules
      .filter((r) => r.category === "accessibility.axe")
      .forEach((r) => {
        next[r.id] = val;
      });
    setSelectedAxeRules(next);
  };

  const toggleAllCategories = (val: boolean) => {
    setSelectedRules((prev) => {
      const next = { ...prev };
      for (const cat of Object.keys(next)) {
        next[cat] = Object.fromEntries(Object.keys(next[cat]).map((k) => [k, val]));
      }
      return next;
    });
    toggleAllAxeRules(val);
  };

  const validUrls = urls.filter((u) => u.url.trim() !== "");
  const activeViewports = DEFAULT_VIEWPORTS.filter((v) => selectedViewports[v.name]);
  const canStart =
    validUrls.length > 0 &&
    activeViewports.length > 0 &&
    (Object.values(selectedRules).some((cat) => Object.values(cat).some(Boolean)) || Object.values(selectedAxeRules).some(Boolean));

  const resetToDefaults = () => {
    if (!window.confirm("¿Estás seguro de que quieres restaurar la configuración a sus valores por defecto? Se perderán tus cambios actuales.")) {
      return;
    }

    setProjectName("");
    setUrls([{ url: "", name: "", type: "general" }]);
    setSelectedViewports({ desktop: true, tablet: false, mobile: true });
    setSelectedRules(JSON.parse(JSON.stringify(RULE_CATEGORY_MAP)));
    setSelectedAxeRules({ ...DEFAULT_AXE_RULES });
    setExclusionLines([...backendExclusions]);
    setExclusionInput("");
    setAdditionalColors([]);
    setColorInput("");
    setColorError(null);
  };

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
          rules: buildRulesConfig(selectedRules, selectedAxeRules),
          exclusions: {
            global: exclusionLines.filter((s) => s.trim()),
          },
          additionalColors: additionalColors.filter((c) => c.trim()),
        });
      } finally {
        setSubmitting(false);
      }
    },
    [canStart, submitting, onStart, projectName, validUrls, activeViewports, selectedRules, selectedAxeRules, exclusionLines, additionalColors]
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
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {Object.keys(RULE_CATEGORY_MAP).map((cat) => {
                const catRules = availableRules.filter((r) => r.category === cat);
                const someEnabled = Object.values(selectedRules[cat]).some(Boolean);
                const allEnabled = Object.values(selectedRules[cat]).every(Boolean);
                return (
                  <div key={cat} className={cn("flex flex-col border rounded-xl overflow-hidden transition-all", someEnabled ? "border-accent-200 shadow-sm" : "border-neutral-200")}>
                    {/* Header de la categoría */}
                    <button
                      type="button"
                      onClick={() => toggleCategory(cat)}
                      className={cn(
                        "flex items-center gap-3 px-3 py-2.5 text-left transition-all group",
                        someEnabled ? "bg-accent-50" : "bg-white hover:bg-neutral-50"
                      )}
                      id={`cat-${cat}`}
                    >
                      <div
                        className={cn(
                          "w-8 h-8 rounded-md flex items-center justify-center text-sm flex-shrink-0 transition-colors",
                          someEnabled ? "bg-accent-600 text-white" : "bg-neutral-100 text-neutral-500 group-hover:bg-neutral-200"
                        )}
                      >
                        {categoryIcon(cat)}
                      </div>
                      <div className="min-w-0">
                        <div className={cn("text-sm font-medium", someEnabled ? "text-accent-800" : "text-neutral-700")}>
                          {categoryLabel(cat)}
                        </div>
                      </div>
                      <div className="ml-auto">
                        <div
                          className={cn(
                            "w-4 h-4 rounded border-2 flex items-center justify-center transition-all",
                            allEnabled ? "bg-accent-600 border-accent-600" : someEnabled ? "bg-accent-500 border-accent-500" : "border-neutral-300"
                          )}
                        >
                          {someEnabled && (
                            <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 10">
                              {allEnabled ? (
                                <path d="M1.5 5L4 7.5L8.5 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                              ) : (
                                <path d="M2 5H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                              )}
                            </svg>
                          )}
                        </div>
                      </div>
                    </button>

                    {/* Lista de reglas individuales */}
                    <div className="flex flex-col gap-0 border-t border-neutral-100 bg-white divide-y divide-neutral-50">
                      {catRules.map((r) => {
                        const ruleKey = RULE_ID_TO_CONFIG_KEY[r.id];
                        if (!ruleKey) return null;
                        const active = selectedRules[cat][ruleKey];
                        return (
                          <label
                            key={r.id}
                            className="flex items-start gap-3 px-4 py-2.5 cursor-pointer hover:bg-neutral-50 transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleRule(cat, ruleKey)}
                              className="mt-0.5 rounded text-accent-600 focus:ring-accent-500 border-neutral-300 bg-neutral-100"
                            />
                            <div className="min-w-0 flex-1">
                              <div className={cn("text-xs font-medium", active ? "text-neutral-800" : "text-neutral-500")}>
                                {r.name}
                              </div>
                              <div className="text-[11px] text-neutral-400 mt-0.5 leading-relaxed">
                                {r.description}
                              </div>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* BLOQUE ESPECIAL PARA REGLAS DE AXE-CORE (CON BUSCADOR) */}
            <div className="mt-6 border rounded-xl overflow-hidden border-neutral-200">
              <div className="bg-white px-4 py-3 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-md bg-accent-100 text-accent-700 flex items-center justify-center flex-shrink-0">
                    <Monitor className="w-4 h-4" /> {/* Or any icon */}
                  </div>
                  <div>
                    <h3 className="text-sm font-medium text-neutral-800">Accesibilidad (Axe-core)</h3>
                    <p className="text-[11px] text-neutral-500">Selecciona validaciones específicas de WCAG</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="Buscar regla axe..."
                    value={axeSearchQuery}
                    onChange={(e) => setAxeSearchQuery(e.target.value)}
                    className="text-xs px-3 py-1.5 border border-neutral-200 rounded-md focus:outline-none focus:ring-1 focus:ring-accent-500 w-full sm:w-48"
                  />
                  <button
                    type="button"
                    onClick={() => toggleAllAxeRules(!Object.values(selectedAxeRules).some(Boolean))}
                    className="text-[11px] font-medium text-accent-600 hover:text-accent-700 bg-accent-50 hover:bg-accent-100 px-2.5 py-1.5 rounded-md transition-colors whitespace-nowrap"
                  >
                    {Object.values(selectedAxeRules).some(Boolean) ? "Desmarcar todo" : "Marcar todo"}
                  </button>
                </div>
              </div>

              <div className="bg-white divide-y divide-neutral-50 max-h-80 overflow-y-auto">
                {availableRules
                  .filter((r) => r.category === "accessibility.axe" && r.id in DEFAULT_AXE_RULES)
                  .filter((r) =>
                    r.name.toLowerCase().includes(axeSearchQuery.toLowerCase()) ||
                    r.id.toLowerCase().includes(axeSearchQuery.toLowerCase()) ||
                    (r.description && r.description.toLowerCase().includes(axeSearchQuery.toLowerCase()))
                  )
                  .map((r) => {
                    const active = !!selectedAxeRules[r.id];
                    return (
                      <label
                        key={r.id}
                        className="flex items-start gap-3 px-4 py-2.5 cursor-pointer hover:bg-neutral-50 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleAxeRule(r.id)}
                          className="mt-0.5 rounded text-accent-600 focus:ring-accent-500 border-neutral-300 bg-neutral-100"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className={cn("text-xs font-medium", active ? "text-neutral-800" : "text-neutral-500")}>
                              {r.id}
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">
                            {r.description || r.name}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                {availableRules.filter((r) => r.category === "accessibility.axe").length === 0 && (
                  <div className="px-4 py-6 text-center text-xs text-neutral-400 italic">
                    Cargando reglas de Axe-core...
                  </div>
                )}
              </div>
            </div>
          </>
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

      {/* Colores adicionales permitidos (paleta personalizada) */}
      <div className="card overflow-hidden">
        <button
          type="button"
          onClick={() => setColorsOpen((v) => !v)}
          className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-neutral-50 transition-colors"
          id="additional-colors-toggle-btn"
          aria-expanded={colorsOpen}
        >
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-accent-500" />
            <div>
              <span className="text-sm font-semibold text-neutral-800">
                Colores adicionales permitidos
              </span>
              <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-neutral-100 text-neutral-500 font-medium">
                {additionalColors.length > 0 ? `${additionalColors.length} activos` : "opcional"}
              </span>
            </div>
          </div>
          {colorsOpen
            ? <ChevronUp className="w-4 h-4 text-neutral-400" />
            : <ChevronDown className="w-4 h-4 text-neutral-400" />
          }
        </button>

        {colorsOpen && (
          <div className="px-5 pb-5 border-t border-neutral-100 pt-4 animate-fade-in">
            <p className="text-xs text-neutral-500 mb-3 leading-relaxed">
              Agrega colores extra que se aceptarán como válidos además de la paleta institucional.
              Admite formato HEX (<code className="font-mono bg-neutral-100 px-1 rounded">#1A73E8</code>),
              RGB (<code className="font-mono bg-neutral-100 px-1 rounded">rgb(26, 115, 232)</code>) o
              RGBA (<code className="font-mono bg-neutral-100 px-1 rounded">rgba(26, 115, 232, 0.8)</code>).
            </p>

            {/* Chips de colores adicionales */}
            {additionalColors.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {additionalColors.map((color, i) => {
                  const previewHex = parseValidColor(color) ?? color;
                  return (
                    <span
                      key={`${color}-${i}`}
                      className="flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-full bg-neutral-100 text-neutral-700 border border-neutral-200"
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-neutral-300 flex-shrink-0"
                        style={{ backgroundColor: previewHex }}
                        aria-hidden="true"
                      />
                      {color}
                      <button
                        type="button"
                        onClick={() => removeColor(i)}
                        className="text-neutral-400 hover:text-danger-500 transition-colors"
                        aria-label={`Eliminar color ${color}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}

            {/* Input para agregar color */}
            <div className="flex gap-2 items-center">
              <div className="relative flex-1 flex items-center">
                <span
                  className="absolute left-2.5 w-4 h-4 rounded-full border border-neutral-300 flex-shrink-0 transition-colors"
                  style={{ backgroundColor: parseValidColor(colorInput) ?? "transparent" }}
                  aria-hidden="true"
                />
                <input
                  id="additional-color-input"
                  type="text"
                  placeholder="#1A73E8, rgb(26, 115, 232), rgba(26, 115, 232, 0.8)…"
                  value={colorInput}
                  onChange={(e) => {
                    setColorInput(e.target.value);
                    if (colorError) setColorError(null);
                  }}
                  onKeyDown={handleColorKeyDown}
                  className="w-full pl-8 pr-3 py-2 text-sm font-mono border border-neutral-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-accent-500 focus:border-transparent transition-all placeholder-neutral-300"
                />
              </div>
              <button
                type="button"
                onClick={addColor}
                disabled={!colorInput.trim()}
                className={cn(
                  "flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                  colorInput.trim()
                    ? "bg-accent-50 text-accent-700 hover:bg-accent-100 border border-accent-200"
                    : "bg-neutral-100 text-neutral-400 border border-neutral-200 cursor-not-allowed"
                )}
                id="add-color-btn"
              >
                <Plus className="w-4 h-4" />
                Agregar
              </button>
            </div>
            {colorError && (
              <p className="text-xs text-danger-600 mt-1.5">{colorError}</p>
            )}
            <p className="text-xs text-neutral-400 mt-2">
              Pulsa <kbd className="px-1.5 py-0.5 bg-neutral-100 rounded border border-neutral-200 font-sans">Enter</kbd> para agregar rápidamente.
              Estos colores se fusionarán con la paleta definida en <code className="font-mono">config/visual-identity.yaml</code>.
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
      <div className="flex justify-between items-center pb-8 border-t border-neutral-100 pt-6 mt-4">
        <button
          type="button"
          onClick={resetToDefaults}
          disabled={submitting}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
        >
          <RotateCcw className="w-4 h-4" />
          Restaurar configuración
        </button>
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
