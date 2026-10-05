import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import path from "path";

/**
 * Build de la plantilla del reporte HTML descargable.
 * Genera un único archivo autocontenido (JS + CSS embebidos) en dist-report/report.html,
 * que el backend (src/reporters/html/html-reporter.ts) usa como plantilla e inyecta los resultados.
 */
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  build: {
    outDir: "dist-report",
    emptyOutDir: true,
    rollupOptions: {
      input: path.resolve(import.meta.dirname, "report.html"),
    },
  },
});
