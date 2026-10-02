import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { AuditStatus, AuditSeverity } from "../types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function statusColor(status: AuditStatus): string {
  const map: Record<AuditStatus, string> = {
    passed: "#16a34a",
    failed: "#dc2626",
    warning: "#d97706",
    error: "#be123c",
    "not-applicable": "#6b7280",
  };
  return map[status] ?? "#6b7280";
}

export function statusBg(status: AuditStatus): string {
  const map: Record<AuditStatus, string> = {
    passed: "#dcfce7",
    failed: "#fee2e2",
    warning: "#fef3c7",
    error: "#ffe4e6",
    "not-applicable": "#f3f4f6",
  };
  return map[status] ?? "#f3f4f6";
}

export function severityColor(sev: AuditSeverity): string {
  const map: Record<AuditSeverity, string> = {
    critical: "#dc2626",
    high: "#ef4444",
    medium: "#f59e0b",
    low: "#6b7280",
    info: "#3b82f6",
  };
  return map[sev] ?? "#6b7280";
}

export function severityDotClass(sev: AuditSeverity): string {
  return `sev-${sev}`;
}

export function formatDuration(ms?: number): string {
  if (!ms) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatDate(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("es-CO", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function categoryLabel(cat: string): string {
  const map: Record<string, string> = {
    accessibility: "Accesibilidad",
    typography: "Tipografía",
    responsive: "Responsive",
    images: "Imágenes",
    interaction: "Interacción",
    visualIdentity: "Identidad Visual",
    system: "Sistema",
  };
  return map[cat] ?? cat;
}

export function categoryIcon(cat: string): string {
  return {
    accessibility: "♿",
    typography: "Aa",
    responsive: "📱",
    images: "🖼",
    interaction: "🖱",
    visualIdentity: "🎨",
    system: "⚙",
  }[cat] ?? "●";
}
