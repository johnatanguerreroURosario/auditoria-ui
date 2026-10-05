import { spawn, type ChildProcess } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as http from "node:http";

/**
 * Prueba funcional de la API REST: levanta el servidor real (api-server.ts)
 * en un puerto libre y una página fixture local para auditar.
 */
describe("API REST (api-server)", () => {
  const API_PORT = 3917;
  const base = `http://127.0.0.1:${API_PORT}`;
  let proc: ChildProcess;
  let fixture: http.Server;
  let fixtureUrl: string;

  beforeAll(async () => {
    fixture = http.createServer((_q, res) => {
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><title>Fixture</title>
        <style>body{font-family:Nunito,sans-serif;font-size:16px}</style></head>
        <body><main><h1>Hola</h1><p>Texto de prueba.</p>
        <img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" ></main></body></html>`);
    });
    await new Promise<void>((r) => fixture.listen(0, "127.0.0.1", () => r()));
    fixtureUrl = `http://127.0.0.1:${(fixture.address() as { port: number }).port}`;

    proc = spawn(process.execPath, ["--import", "tsx", "src/api-server.ts"], {
      cwd: process.cwd(),
      env: { ...process.env, PORT: String(API_PORT), HOST: "127.0.0.1", NODE_ENV: "development" },
      stdio: "pipe",
    });

    // Esperar a que responda
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      try {
        const r = await fetch(`${base}/api/rules`);
        if (r.ok) return;
      } catch {
        /* aún no arranca */
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error("El API server no arrancó a tiempo");
  }, 30000);

  afterAll(async () => {
    proc?.kill();
    await new Promise<void>((r) => fixture.close(() => r()));
  });

  it("GET /api/rules lista el catálogo de reglas", async () => {
    const rules = (await (await fetch(`${base}/api/rules`)).json()) as Array<{ id: string }>;
    expect(rules.length).toBeGreaterThanOrEqual(9);
    expect(rules.map((r) => r.id)).toContain("typography.font-family");
  });

  it("GET /api/axe-rules lista reglas de axe", async () => {
    const rules = (await (await fetch(`${base}/api/axe-rules`)).json()) as Array<{ id: string }>;
    expect(rules.map((r) => r.id)).toContain("color-contrast");
  });

  it("GET /api/exclusions refleja exclusions.yaml", async () => {
    const ex = (await (await fetch(`${base}/api/exclusions`)).json()) as { global: string[] };
    expect(ex.global).toContain(".header__mobile");
    expect(ex.global.length).toBeGreaterThanOrEqual(10);
  });

  it("POST /api/audit sin URLs devuelve 400", async () => {
    const r = await fetch(`${base}/api/audit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ urls: [] }),
    });
    expect(r.status).toBe(400);
  });

  it("status/results/delete de sesión inexistente devuelven 404", async () => {
    expect((await fetch(`${base}/api/audit/nope/status`)).status).toBe(404);
    expect((await fetch(`${base}/api/audit/nope/results`)).status).toBe(404);
    expect((await fetch(`${base}/api/audit/nope`, { method: "DELETE" })).status).toBe(404);
  });

  it("flujo completo: iniciar auditoría, consultar progreso, resultados, reportes y borrar", async () => {
    const start = await fetch(`${base}/api/audit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        urls: [{ url: fixtureUrl, name: "Fixture" }],
        viewports: [{ name: "desktop", width: 1440, height: 900 }],
        filterCategory: "typography",
      }),
    });
    expect(start.status).toBe(202);
    const { sessionId } = (await start.json()) as { sessionId: string };
    expect(sessionId).toBeTruthy();

    let status: { status: string; results?: Array<{ ruleId: string; status: string }>; error?: string } = {
      status: "queued",
    };
    const deadline = Date.now() + 90000;
    while (Date.now() < deadline) {
      status = await (await fetch(`${base}/api/audit/${sessionId}/status`)).json();
      if (status.status === "completed" || status.status === "error") break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    expect(status.error).toBeUndefined();
    expect(status.status).toBe("completed");
    expect(status.results?.length).toBeGreaterThan(0);
    // Nunito está autorizada en visual-identity.yaml → no debe haber advertencia de fuente
    expect(status.results?.some((r) => r.ruleId === "typography.font-family.unapproved-font")).toBe(false);

    const results = await fetch(`${base}/api/audit/${sessionId}/results`);
    expect(results.status).toBe(200);

    const html = await fetch(`${base}/api/audit/${sessionId}/report/html`);
    expect(html.status).toBe(200);
    const xlsx = await fetch(`${base}/api/audit/${sessionId}/report/excel`);
    expect(xlsx.status).toBe(200);
    expect((await xlsx.arrayBuffer()).byteLength).toBeGreaterThan(1000);

    const del = await fetch(`${base}/api/audit/${sessionId}`, { method: "DELETE" });
    expect(del.status).toBe(200);
    expect((await fetch(`${base}/api/audit/${sessionId}/status`)).status).toBe(404);
  }, 120000);
});
