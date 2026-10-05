import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { ReportApp, type ReportData } from "./ReportApp";

declare global {
  interface Window {
    __AUDIT_REPORT__?: ReportData;
  }
}

const data: ReportData = window.__AUDIT_REPORT__ ?? {
  projectName: "Reporte de auditoría",
  generatedAt: new Date().toISOString(),
  results: [],
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ReportApp data={data} />
  </StrictMode>
);
