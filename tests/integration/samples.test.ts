import * as http from "node:http";
import * as fs from "node:fs";
import * as path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AuditRunner } from "../../src/core/runner.js";
import { RuleRegistry } from "../../src/core/registry.js";
import { getAllStandardRules } from "../../src/rules/index.js";
import { loadConfiguration } from "../../src/core/config-loader.js";

const SAMPLES_DIR = path.resolve(__dirname, "../samples-html");
const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".bmp": "image/bmp",
};

describe("Integration: samples HTML (pass-all / fail-all)", () => {
  let server: http.Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const file = path.join(SAMPLES_DIR, path.basename((req.url || "/").split("?")[0]));
      if (!fs.existsSync(file)) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
      res.end(fs.readFileSync(file));
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", () => {
        baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
        resolve();
      })
    );
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function audit(page: string) {
    const config = loadConfiguration({ overrideUrl: `${baseUrl}/${page}` });
    config.viewports = [{ name: "desktop", width: 1440, height: 900 }];
    const registry = new RuleRegistry();
    registry.registerMany(getAllStandardRules());
    const runner = new AuditRunner({ config, registry, headed: false, outputDir: "reports/test-output" });
    return runner.run();
  }

  it("pass-all.html no genera ningún hallazgo fallido ni advertencia", async () => {
    const summary = await audit("pass-all.html");
    const bad = summary.results.filter((r) => r.status === "failed" || r.status === "warning" || r.status === "error");
    expect(bad.map((r) => `${r.ruleId}: ${r.message}`)).toEqual([]);
  }, 120000);

  it("fail-all.html incumple todas las reglas", async () => {
    const summary = await audit("fail-all.html");
    const failed = new Set(
      summary.results.filter((r) => r.status === "failed" || r.status === "warning").map((r) => r.ruleId)
    );
    const prefixes = [
      "axe.",
      "images.max-size",
      "images.format",
      "interaction.links",
      "interaction.menus",
      "responsive.horizontal-overflow",
      "typography.font-family",
      "typography.font-size",
      "visualIdentity.colors",
    ];
    for (const prefix of prefixes) {
      expect([...failed].some((id) => id.startsWith(prefix)), `Sin fallo para ${prefix}`).toBe(true);
    }
  }, 120000);
});
