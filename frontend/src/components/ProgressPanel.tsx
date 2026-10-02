import { Terminal, Clock, Globe, Monitor } from "lucide-react";
import type { AuditSessionStatus } from "../types";
import { cn } from "../lib/utils";

interface ProgressPanelProps {
  status: AuditSessionStatus;
}

export function ProgressPanel({ status }: ProgressPanelProps) {
  const { progress } = status;
  const pct =
    progress.totalRules > 0
      ? Math.round((progress.completedRules / progress.totalRules) * 100)
      : 0;

  const isRunning = status.status === "running" || status.status === "queued";
  const elapsed = status.startedAt
    ? ((Date.now() - new Date(status.startedAt).getTime()) / 1000).toFixed(0)
    : "0";

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header card */}
      <div className="card p-6 text-center">
        <div className="flex justify-center mb-4">
          <div className="relative">
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center"
              style={{
                background: "linear-gradient(135deg, #dbeafe, #bfdbfe)",
              }}
            >
              <div
                className="w-10 h-10 rounded-full border-4 border-accent-500 border-t-transparent animate-spin-slow"
                aria-hidden
              />
            </div>
          </div>
        </div>
        <h2 className="text-lg font-semibold text-neutral-900 mb-1">
          {status.status === "queued" ? "Iniciando auditoría…" : "Auditoría en progreso"}
        </h2>
        <p className="text-sm text-neutral-500">
          Playwright está navegando y ejecutando las reglas de auditoría
        </p>

        <div className="flex justify-center gap-6 mt-4 text-xs text-neutral-500">
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            {elapsed}s transcurridos
          </div>
          <div className="flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" />
            {progress.currentUrl || "Preparando…"}
          </div>
          {progress.currentViewport && (
            <div className="flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5" />
              {progress.currentViewport}
            </div>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {progress.totalRules > 0 && (
        <div className="card p-5">
          <div className="flex justify-between text-xs text-neutral-500 mb-2">
            <span>
              <strong className="text-neutral-800">{progress.completedRules}</strong> /{" "}
              {progress.totalRules} pruebas
            </span>
            <span>{pct}%</span>
          </div>
          <div className="h-2 bg-neutral-100 rounded-full overflow-hidden">
            <div
              className={cn(
                "h-full rounded-full transition-all duration-500",
                isRunning ? "progress-shimmer" : "bg-accent-500"
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
          {progress.currentRule && (
            <p className="text-xs text-neutral-400 mt-2 truncate">
              Ejecutando: <span className="text-neutral-600">{progress.currentRule}</span>
            </p>
          )}
        </div>
      )}

      {/* Live log */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-3">
          <Terminal className="w-4 h-4 text-neutral-500" />
          <h3 className="text-sm font-medium text-neutral-700">Log en vivo</h3>
          {isRunning && (
            <span className="ml-auto flex items-center gap-1.5 text-xs text-success-600">
              <span className="w-1.5 h-1.5 rounded-full bg-success-500 animate-pulse" />
              En ejecución
            </span>
          )}
        </div>

        <div
          className="bg-neutral-950 rounded-lg p-3 h-56 overflow-y-auto font-mono text-xs space-y-0.5"
          id="audit-log"
          aria-live="polite"
          aria-label="Log de auditoría"
        >
          {progress.log.length === 0 ? (
            <p className="text-neutral-500">Esperando inicio…</p>
          ) : (
            [...progress.log].reverse().map((line, i) => (
              <div
                key={i}
                className={cn(
                  "leading-5",
                  line.startsWith("✅") || line.startsWith("✓")
                    ? "text-emerald-400"
                    : line.startsWith("❌")
                    ? "text-red-400"
                    : line.startsWith("🌐")
                    ? "text-blue-300"
                    : line.startsWith("  📱")
                    ? "text-sky-400"
                    : "text-neutral-400"
                )}
              >
                {line}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
