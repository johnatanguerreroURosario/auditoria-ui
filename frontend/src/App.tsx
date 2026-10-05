import { useState, useEffect, useRef, useCallback } from "react";
import type { AuditResult, AuditSessionStatus, RuleDescriptor } from "./types";
import {
  fetchRules,
  fetchAxeRules,
  startAudit,
  fetchAuditStatus,
  fetchAuditResults,
  downloadHtmlReport,
  downloadExcelReport,
  clearAuditSession,
} from "./api";
import { AuditSetupPanel } from "./components/AuditSetupPanel";
import { ProgressPanel } from "./components/ProgressPanel";
import { ResultsPanel } from "./components/ResultsPanel";
import { Header } from "./components/Header";
import { cn } from "./lib/utils";

type AppView = "setup" | "running" | "results";

export default function App() {
  const [view, setView] = useState<AppView>("setup");
  const [availableRules, setAvailableRules] = useState<RuleDescriptor[]>([]);
  const [rulesLoading, setRulesLoading] = useState(true);
  const [rulesError, setRulesError] = useState<string | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessionStatus, setSessionStatus] = useState<AuditSessionStatus | null>(null);
  const [results, setResults] = useState<AuditResult[]>([]);
  const [startError, setStartError] = useState<string | null>(null);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load rule catalog on mount
  useEffect(() => {
    Promise.all([fetchRules(), fetchAxeRules()])
      .then(([rules, axeRules]) => {
        setAvailableRules([...rules, ...axeRules]);
      })
      .catch((e: Error) => setRulesError(e.message))
      .finally(() => setRulesLoading(false));
  }, []);

  // Polling logic
  const startPolling = useCallback(
    (id: string) => {
      if (pollRef.current) clearInterval(pollRef.current);

      pollRef.current = setInterval(async () => {
        try {
          const status = await fetchAuditStatus(id);
          setSessionStatus(status);

          if (status.status === "completed") {
            clearInterval(pollRef.current!);
            pollRef.current = null;
            if (status.results) {
              setResults(status.results);
            } else {
              const { results: r } = await fetchAuditResults(id);
              setResults(r);
            }
            setView("results");
          } else if (status.status === "error") {
            clearInterval(pollRef.current!);
            pollRef.current = null;
            setView("results");
          }
        } catch {
          // keep polling even on transient network errors
        }
      }, 1200);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const handleStartAudit = useCallback(
    async (params: Parameters<typeof startAudit>[0]) => {
      setStartError(null);
      try {
        const { sessionId: id } = await startAudit(params);
        setSessionId(id);
        setResults([]);
        setSessionStatus(null);
        setView("running");
        startPolling(id);
      } catch (e) {
        setStartError((e as Error).message);
      }
    },
    [startPolling]
  );

  const handleReset = useCallback(async () => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
    if (sessionId) {
      clearAuditSession(sessionId).catch(() => undefined);
    }
    setSessionId(null);
    setSessionStatus(null);
    setResults([]);
    setStartError(null);
    setView("setup");
  }, [sessionId]);

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      <Header
        onNewAudit={view !== "setup" ? handleReset : undefined}
        view={view}
      />

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8">
        <div
          className={cn(
            "animate-fade-in",
            view === "setup" ? "block" : "hidden"
          )}
        >
          <AuditSetupPanel
            availableRules={availableRules}
            rulesLoading={rulesLoading}
            rulesError={rulesError}
            onStart={handleStartAudit}
            startError={startError}
          />
        </div>

        <div
          className={cn(
            "animate-fade-in",
            view === "running" ? "block" : "hidden"
          )}
        >
          {sessionStatus && (
            <ProgressPanel status={sessionStatus} />
          )}
        </div>

        <div
          className={cn(
            "animate-fade-in",
            view === "results" ? "block" : "hidden"
          )}
        >
          {(results.length > 0 || sessionStatus?.status === "error") && (
            <ResultsPanel
              results={results}
              sessionStatus={sessionStatus}
              onNewAudit={handleReset}
              onDownloadHtml={() => downloadHtmlReport(sessionId!)}
              onDownloadExcel={() => downloadExcelReport(sessionId!)}
            />
          )}
        </div>
      </main>
    </div>
  );
}
