#!/usr/bin/env node
import { Command } from "commander";
import { loadConfiguration } from "./core/config-loader.js";
import { RuleRegistry } from "./core/registry.js";
import { AuditRunner } from "./core/runner.js";
import { getAllStandardRules } from "./rules/index.js";

async function main() {
  const program = new Command();

  program
    .name("auditoria-ui")
    .description("Suite de testing automatizado para auditoría de accesibilidad, UI/UX, responsive y calidad web")
    .version("1.0.0")
    .option("-u, --url <url>", "Sobrescribir la lista de URLs y auditar una URL específica")
    .option("-c, --category <category>", "Filtrar ejecución por categoría (accessibility, typography, responsive, images, interaction, visualIdentity)")
    .option("--headed", "Ejecutar el navegador Playwright con interfaz gráfica (modo headed)", false)
    .option("--config-dir <path>", "Ruta al directorio de configuración personalizado", "./config")
    .option("-o, --output-dir <path>", "Directorio donde se generarán los reportes", "./reports");

  program.parse(process.argv);
  const options = program.opts();

  console.log("-----------------------------------------------------------------");
  console.log("🔍 Inicializando Suite de Auditoría Web Automatizada");
  console.log("-----------------------------------------------------------------");

  // 1. Cargar configuraciones
  const config = loadConfiguration({
    configDir: options.configDir,
    overrideUrl: options.url,
    overrideCategory: options.category,
  });

  // 2. Inicializar registro de reglas
  const registry = new RuleRegistry();
  registry.registerMany(getAllStandardRules());

  // 3. Crear y ejecutar el Runner
  const runner = new AuditRunner({
    config,
    registry,
    headed: options.headed,
    filterCategory: options.category,
    outputDir: options.outputDir,
  });

  const summary = await runner.run();

  const failedCount = summary.results.filter((r) => r.status === "failed" || r.status === "error").length;
  if (failedCount > 0) {
    console.log(`⚠️ Se identificaron ${failedCount} incumplimientos o incidencias técnicas.`);
  } else {
    console.log(`🎉 Todas las validaciones evaluadas superaron la auditoría exitosamente.`);
  }
}

main().catch((err) => {
  console.error("❌ Error crítico en ejecución de la suite:", err);
  process.exit(1);
});
