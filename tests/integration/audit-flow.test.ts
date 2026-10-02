import * as http from "node:http";
import * as fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuditRunner } from "../../src/core/runner.js";
import { RuleRegistry } from "../../src/core/registry.js";
import { getAllStandardRules } from "../../src/rules/index.js";
import { loadConfiguration } from "../../src/core/config-loader.js";

describe("Integration: Audit Flow E2E", () => {
  let server: http.Server;
  let serverUrl: string;

  beforeAll(async () => {
    // Montar servidor HTTP local con una página fixture
    server = http.createServer((_req, res) => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`
        <!DOCTYPE html>
        <html lang="es">
          <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Página de Prueba Fixture</title>
            <style>
              body { font-family: Roboto, Arial, sans-serif; font-size: 16px; margin: 0; padding: 20px; color: #1A1A1A; }
              nav a { font-size: 14px; margin-right: 10px; }
              button { font-size: 14px; padding: 8px 16px; background: #00205B; color: #fff; border-radius: 4px; }
            </style>
          </head>
          <body>
            <header>
              <nav aria-label="Principal">
                <a href="/inicio">Inicio</a>
                <a href="/contacto">Contacto</a>
              </nav>
            </header>
            <main>
              <h1>Título de Prueba Principal</h1>
              <p>Este es un párrafo con texto suficiente para validar que los tamaños tipográficos y reglas responsive funcionen.</p>
              
              <!-- Imagen con error intencional: sin alt -->
              <img id="img-sin-alt" src="data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='100' height='100'><circle cx='50' cy='50' r='40' fill='red'/></svg>">
              
              <button type="button" aria-label="Enviar formulario">Enviar</button>
            </main>
          </body>
        </html>
      `);
    });

    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        const addr = server.address() as { port: number };
        serverUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it("debe ejecutar la suite contra la URL de prueba y generar reportes HTML y Excel", async () => {
    const config = loadConfiguration({
      overrideUrl: serverUrl,
    });
    // Limitar a un viewport para agilizar el test de integración
    config.viewports = [{ name: "desktop", width: 1440, height: 900 }];

    const registry = new RuleRegistry();
    registry.registerMany(getAllStandardRules());

    const runner = new AuditRunner({
      config,
      registry,
      headed: false,
      outputDir: "reports/test-output",
    });

    const summary = await runner.run();

    expect(summary.results.length).toBeGreaterThan(5);

    // Verificar que detectó la imagen sin alt
    const altFail = summary.results.find((r) => r.ruleId === "accessibility.alt-text" && r.status === "failed");
    expect(altFail).toBeDefined();

    // Verificar generación de reportes en disco
    expect(fs.existsSync(summary.htmlReportPath)).toBe(true);
    expect(fs.existsSync(summary.excelReportPath)).toBe(true);

    const htmlContent = fs.readFileSync(summary.htmlReportPath, "utf-8");
    expect(htmlContent).toContain("Suite de Auditoría Web Automatizada");
    expect(htmlContent).toContain(serverUrl);

    const excelStats = fs.statSync(summary.excelReportPath);
    expect(excelStats.size).toBeGreaterThan(1000);
  });
});
