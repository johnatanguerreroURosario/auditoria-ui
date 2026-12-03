import express, { Request, Response } from "express";
import cors from "cors";
import * as path from "node:path";
import * as fs from "node:fs";
import * as os from "node:os";
import { RuleRegistry } from "./core/registry.js";
import { AuditRunner } from "./core/runner.js";
import { getAllStandardRules } from "./rules/index.js";
import { loadConfiguration } from "./core/config-loader.js";
import type { AppConfig, ExclusionsConfig, ViewportConfig, RulesToggleConfig } from "./models/config.js";
import type { AuditResult } from "./models/audit-result.js";

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || "0.0.0.0";
const IS_PRODUCTION = process.env.NODE_ENV === "production";
// En producción (Vercel) el filesystem es de solo lectura salvo /tmp.
const REPORTS_ROOT = process.env.REPORTS_DIR
  ? path.resolve(process.env.REPORTS_DIR)
  : IS_PRODUCTION
    ? path.join(os.tmpdir(), "auditoria-reports")
    : path.resolve(process.cwd(), "reports");
const FRONTEND_DIST = path.resolve(process.cwd(), "frontend", "dist");

// En producción frontend y API comparten origen, por lo que CORS solo se habilita en desarrollo
// (o si se define CORS_ORIGIN explícitamente).
if (process.env.CORS_ORIGIN) {
  app.use(cors({ origin: process.env.CORS_ORIGIN.split(",") }));
} else if (!IS_PRODUCTION) {
  app.use(cors({ origin: "http://localhost:5173" }));
}
app.use(express.json());

// ─── In-memory session store (no persistence) ─────────────────────────────
interface AuditSession {
  id: string;
  status: "queued" | "running" | "completed" | "error";
  progress: {
    currentUrl: string;
    currentViewport: string;
    currentRule: string;
    completedRules: number;
    totalRules: number;
    log: string[];
  };
  results: AuditResult[];
  htmlReportPath?: string;
  excelReportPath?: string;
  durationMs?: number;
  error?: string;
  startedAt: string;
}

const sessions = new Map<string, AuditSession>();

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// ─── GET /api/rules – catalog of available rules ──────────────────────────
app.get("/api/rules", (_req: Request, res: Response) => {
  const rules = getAllStandardRules();
  res.json(
    rules.map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      description: r.description,
    }))
  );
});

const ENABLED_AXE_RULES = [
  "image-alt",
  "color-contrast",
  "heading-order",
  "page-has-heading-one",
  "empty-heading",
  "tabindex",
  "region",
  "button-name",
  "link-name",
] as const;

const ENABLED_AXE_RULES_SET = new Set<string>(ENABLED_AXE_RULES);

// ─── GET /api/axe-rules – catalog of enabled axe-core rules ───────────────
app.get("/api/axe-rules", async (_req: Request, res: Response) => {
  try {
    const axe = await import("axe-core");
    const rules = axe.default.getRules().filter((r) => ENABLED_AXE_RULES_SET.has(r.ruleId));
    res.json(
      rules.map((r) => ({
        id: r.ruleId,
        name: r.description,
        category: "accessibility.axe",
        description: r.help,
      }))
    );
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// ─── GET /api/exclusions – current exclusions config from file ────────────
app.get("/api/exclusions", (_req: Request, res: Response) => {
  try {
    const cfg = loadConfiguration({ configDir: path.resolve(process.cwd(), "config") });
    res.json(cfg.exclusions);
  } catch (e) {
    res.status(500).json({ error: (e as Error).message });
  }
});

// ─── POST /api/audit – start a new audit session ──────────────────────────
interface StartAuditBody {
  projectName?: string;
  urls: Array<{ url: string; name?: string; type?: string }>;
  viewports?: ViewportConfig[];
  rules?: RulesToggleConfig;
  filterCategory?: string;
  /** Selectores adicionales a omitir (se fusionan con los de exclusions.yaml) */
  exclusions?: Partial<ExclusionsConfig>;
  /** Colores adicionales válidos (hex, rgb o rgba) que se fusionan con visual-identity.yaml */
  additionalColors?: string[];
}

app.post("/api/audit", async (req: Request, res: Response) => {
  const body = req.body as StartAuditBody;

  if (!body.urls || body.urls.length === 0) {
    res.status(400).json({ error: "Se requiere al menos una URL." });
    return;
  }

  const sessionId = generateId();
  const outputDir = path.join(REPORTS_ROOT, sessionId);
  fs.mkdirSync(outputDir, { recursive: true });

  const viewports: ViewportConfig[] = body.viewports ?? [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ];

  const rulesConfig: RulesToggleConfig = body.rules ?? {
    accessibility: {
      axeRules: [...ENABLED_AXE_RULES],
    },
    typography: { fontFamily: true, fontSize: true },
    responsive: { horizontalOverflow: true },
    images: { maxSize: true, format: true },
    interaction: { menus: true, links: true },
    visualIdentity: { colors: true },
  };

  // Cargar exclusiones base desde exclusions.yaml; si la UI envía `exclusions.global` explícitamente,
  // respetamos la lista elegida por el usuario (que ya parte de exclusions.yaml y permite quitar ítems).
  const baseConfig = loadConfiguration({ configDir: path.resolve(process.cwd(), "config") });
  const fileExclusions = baseConfig.exclusions;
  const uiExclusions = body.exclusions ?? {};

  const mergedExclusions: ExclusionsConfig = {
    global: Array.isArray(uiExclusions.global)
      ? uiExclusions.global
      : (fileExclusions.global ?? []),
    ...Object.fromEntries(
      Array.from(
        new Set([
          ...Object.keys(fileExclusions).filter((k) => k !== "global"),
          ...Object.keys(uiExclusions).filter((k) => k !== "global"),
        ])
      ).map((cat) => [
        cat,
        [
          ...((fileExclusions[cat] as string[]) ?? []),
          ...((uiExclusions[cat] as string[]) ?? []),
        ],
      ])
    ),
  };

  const baseVisualIdentity = baseConfig.visualIdentity ?? {
    colors: {
      primary: ["#400109", "#77001A", "#D1001E"],
      secondary: ["#91C7E2", "#D6A75B", "#FFF9EB"],
      text: ["#000000", "#FFFFFF"],
    },
    fonts: {
      allowed: [
        "Carlito",
        "Montserrat",
        "Nunito",
        "Roboto",
        "Greed Condensed",
        "Faculty Glyphic",
        "Faculty Glyphic UR",
        "Studio Feixen Sans",
      ],
    },
    borderRadius: { allowed: [0, 4, 8, 12, 16, 9999] },
  };

  const additionalColors = Array.isArray(body.additionalColors)
    ? body.additionalColors.map((c) => c.trim()).filter(Boolean)
    : [];

  const mergedVisualIdentity = {
    ...baseVisualIdentity,
    colors: {
      ...baseVisualIdentity.colors,
      ...(additionalColors.length > 0 ? { custom: additionalColors } : {}),
    },
  };

  const config: AppConfig = {
    project: { name: body.projectName ?? "Auditoría desde UI" },
    urls: body.urls.map((u) => ({ url: u.url, name: u.name ?? u.url, type: u.type ?? "general" })),
    viewports,
    rules: rulesConfig,
    typography: baseConfig.typography ?? {
      minimumFontSize: { body: 16, button: 14, navigation: 14, heading: 18 },
    },
    images: baseConfig.images ?? {
      maxSize: { default: 300, hero: 500 },
      allowedFormats: ["webp", "avif", "jpeg", "jpg", "png", "svg"],
    },
    headings: baseConfig.headings ?? { allowMultipleH1: false },
    visualIdentity: mergedVisualIdentity,
    exclusions: mergedExclusions,
  };

  const session: AuditSession = {
    id: sessionId,
    status: "queued",
    progress: {
      currentUrl: "",
      currentViewport: "",
      currentRule: "",
      completedRules: 0,
      totalRules: 0,
      log: [],
    },
    results: [],
    startedAt: new Date().toISOString(),
  };
  sessions.set(sessionId, session);

  // Start audit asynchronously
  setImmediate(async () => {
    session.status = "running";
    try {
      const registry = new RuleRegistry();
      registry.registerMany(getAllStandardRules());

      const runner = new AuditRunner({
        config,
        registry,
        headed: false,
        filterCategory: body.filterCategory,
        outputDir,
        onProgress: (event) => {
          if (event.type === "url_start") {
            session.progress.currentUrl = event.url;
            session.progress.log.push(`🌐 Auditando: ${event.url}`);
          } else if (event.type === "viewport_start") {
            session.progress.currentViewport = event.viewport;
            session.progress.log.push(`  📱 Viewport: ${event.viewport}`);
          } else if (event.type === "rule_start") {
            session.progress.currentRule = event.ruleName;
          } else if (event.type === "rule_done") {
            session.progress.completedRules += 1;
            session.progress.log.push(
              `    ✓ [${event.ruleName}] — ${event.resultCount} resultado(s)`
            );
          } else if (event.type === "total_rules") {
            session.progress.totalRules = event.count;
          }
        },
      });

      const summary = await runner.run();
      session.results = summary.results;
      session.htmlReportPath = summary.htmlReportPath;
      session.excelReportPath = summary.excelReportPath;
      session.durationMs = summary.durationMs;
      session.status = "completed";
      session.progress.log.push(`✅ Auditoría completada en ${(summary.durationMs / 1000).toFixed(2)}s`);
    } catch (err) {
      session.status = "error";
      session.error = (err as Error).message;
      session.progress.log.push(`❌ Error: ${(err as Error).message}`);
    }
  });

  res.status(202).json({ sessionId });
});

// ─── GET /api/audit/:id/status – poll session progress ────────────────────
app.get("/api/audit/:id/status", (req: Request, res: Response) => {
  const session = sessions.get(req.params.id as string);
  if (!session) {
    res.status(404).json({ error: "Sesión no encontrada." });
    return;
  }
  res.json({
    id: session.id,
    status: session.status,
    progress: session.progress,
    durationMs: session.durationMs,
    error: session.error,
    startedAt: session.startedAt,
    resultsCount: session.results.length,
    results: session.status === "completed" ? session.results : undefined,
  });
});

// ─── GET /api/audit/:id/results – retrieve all results ───────────────────
app.get("/api/audit/:id/results", (req: Request, res: Response) => {
  const session = sessions.get(req.params.id as string);
  if (!session) {
    res.status(404).json({ error: "Sesión no encontrada." });
    return;
  }
  if (session.status !== "completed") {
    res.status(409).json({ error: "La auditoría aún no ha finalizado.", status: session.status });
    return;
  }
  res.json({ results: session.results });
});

// ─── GET /api/audit/:id/report/html – download HTML report ──────────────
app.get("/api/audit/:id/report/html", (req: Request, res: Response) => {
  const session = sessions.get(req.params.id as string);
  if (!session || !session.htmlReportPath || session.status !== "completed") {
    res.status(404).json({ error: "Reporte HTML no disponible." });
    return;
  }
  res.download(session.htmlReportPath, "audit-report.html");
});

// ─── GET /api/audit/:id/report/excel – download Excel report ────────────
app.get("/api/audit/:id/report/excel", (req: Request, res: Response) => {
  const session = sessions.get(req.params.id as string);
  if (!session || !session.excelReportPath || session.status !== "completed") {
    res.status(404).json({ error: "Reporte Excel no disponible." });
    return;
  }
  res.download(session.excelReportPath, "audit-report.xlsx");
});

// ─── DELETE /api/audit/:id – clear session from memory ──────────────────
app.delete("/api/audit/:id", (req: Request, res: Response) => {
  const session = sessions.get(req.params.id as string);
  if (!session) {
    res.status(404).json({ error: "Sesión no encontrada." });
    return;
  }
  // Optionally clean up temp files
  if (session.htmlReportPath) {
    const dir = path.dirname(session.htmlReportPath);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  sessions.delete(req.params.id as string);
  res.json({ ok: true });
});

// ─── Frontend estático (producción) con fallback SPA ─────────────────────
if (fs.existsSync(path.join(FRONTEND_DIST, "index.html"))) {
  app.use(express.static(FRONTEND_DIST));
  app.use((req: Request, res: Response, next) => {
    if ((req.method !== "GET" && req.method !== "HEAD") || req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.sendFile(path.join(FRONTEND_DIST, "index.html"));
  });
}

app.listen(PORT, HOST, () => {
  console.log(`\n🚀 API Server escuchando en http://${HOST}:${PORT}`);
  if (!IS_PRODUCTION) console.log(`   Frontend esperado en http://localhost:5173\n`);
});
