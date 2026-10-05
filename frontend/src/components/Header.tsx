import { Scan, Plus } from "lucide-react";
import { cn } from "../lib/utils";

type View = "setup" | "running" | "results";

interface HeaderProps {
  onNewAudit?: () => void;
  view: View;
}

export function Header({ onNewAudit, view }: HeaderProps) {
  return (
    <header className="bg-white border-b border-neutral-200 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <div className="flex items-center gap-3">
            <div className="flex-shrink-0 h-10 w-auto flex items-center relative">
              <img
                src="https://upload.wikimedia.org/wikipedia/commons/e/ea/Universidad_del_Rosario_Logo.png"
                alt="Universidad del Rosario"
                className="h-10 object-contain drop-shadow-sm"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  e.currentTarget.parentElement?.querySelector('.fallback-icon')?.classList.remove('hidden');
                }}
              />
              <div className="fallback-icon hidden w-9 h-9 rounded-lg bg-neutral-900 flex items-center justify-center">
                <Scan className="w-5 h-5 text-white" strokeWidth={2} />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-neutral-900 text-sm leading-tight block">
                  Auditoría UI
                </span>
                <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-neutral-100 text-neutral-600 border border-neutral-200">
                  v0.1
                </span>
              </div>
              <span className="text-xs text-neutral-500 leading-tight block">
                Suite de Testing Automatizado
              </span>
            </div>
          </div>

          {/* Breadcrumb pills */}
          <div className="hidden sm:flex items-center gap-1.5">
            {(["setup", "running", "results"] as View[]).map((v, i) => (
              <div key={v} className="flex items-center gap-1.5">
                {i > 0 && (
                  <div className="w-4 h-px bg-neutral-300" />
                )}
                <span
                  className={cn(
                    "text-xs font-medium px-2.5 py-1 rounded-full transition-colors",
                    view === v
                      ? "bg-accent-600 text-white"
                      : view === "results" && i < 2
                      ? "bg-neutral-100 text-neutral-500"
                      : view === "running" && i === 0
                      ? "bg-neutral-100 text-neutral-500"
                      : "text-neutral-400"
                  )}
                >
                  {v === "setup" ? "Configuración" : v === "running" ? "Ejecutando" : "Resultados"}
                </span>
              </div>
            ))}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            {onNewAudit && (
              <button
                onClick={onNewAudit}
                className={cn(
                  "flex items-center gap-1.5 text-sm font-medium px-3 py-1.5 rounded-lg transition-all",
                  "border border-neutral-200 text-neutral-700 hover:bg-neutral-50 hover:border-neutral-300"
                )}
              >
                <Plus className="w-4 h-4" />
                Nueva auditoría
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

