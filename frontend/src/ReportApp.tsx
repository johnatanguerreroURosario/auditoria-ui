import { Scan } from "lucide-react";
import type { AuditResult, AuditSessionStatus } from "./types";
import { ResultsPanel } from "./components/ResultsPanel";
import { formatDate } from "./lib/utils";

export interface ReportData {
  projectName: string;
  generatedAt: string;
  durationMs?: number;
  results: AuditResult[];
}

/** Vista de solo lectura usada en el reporte HTML descargable (CLI y UI). */
export function ReportApp({ data }: { data: ReportData }) {
  const sessionStatus: AuditSessionStatus = {
    id: "report",
    status: "completed",
    progress: { currentUrl: "", currentViewport: "", currentRule: "", completedRules: 0, totalRules: 0, log: [] },
    durationMs: data.durationMs,
    startedAt: data.generatedAt,
    resultsCount: data.results.length,
  };

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <header className="bg-white border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 gap-4">
            <div className="flex items-center gap-3">
              <div className="flex-shrink-0 h-10 w-auto flex items-center relative">
                <img
                  src="https://upload.wikimedia.org/wikipedia/commons/e/ea/Universidad_del_Rosario_Logo.png"
                  alt="Universidad del Rosario"
                  className="h-10 object-contain drop-shadow-sm"
                  onError={(e) => {
                    e.currentTarget.style.display = "none";
                    e.currentTarget.parentElement?.querySelector(".fallback-icon")?.classList.remove("hidden");
                  }}
                />
                <div className="fallback-icon hidden w-9 h-9 rounded-lg bg-neutral-900 flex items-center justify-center">
                  <Scan className="w-5 h-5 text-white" strokeWidth={2} />
                </div>
              </div>
              <div>
                <span className="font-semibold text-neutral-900 text-sm leading-tight block">Auditoría UI</span>
                <span className="text-xs text-neutral-500 leading-tight block">Suite de Testing Automatizado</span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-sm font-medium text-neutral-800 block">{data.projectName}</span>
              <span className="text-xs text-neutral-500 block">Generado: {formatDate(data.generatedAt)}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        <ResultsPanel results={data.results} sessionStatus={sessionStatus} />
      </main>
    </div>
  );
}
