import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { formatBytesToKB } from "../../utils/formatters.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class ImageSizeRule implements AuditRule {
  readonly id = "images.max-size";
  readonly name = "Peso Máximo de Imágenes";
  readonly category = "images";
  readonly description = "Verifica que el tamaño en bytes de las imágenes no supere los límites configurados (ej. 300 KB / 500 KB)";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport, config, interceptedImages } = context;

    const defaultLimitKB = config.images?.maxSize?.default || 300;
    const heroLimitKB = config.images?.maxSize?.hero || 500;
    
    const exclusionSel = buildExclusionSelector(context.exclusions, this.category);

    // Obtener imágenes del DOM y correlacionar con PerformanceResourceTiming
    const domImages = await page.evaluate((exSel) => {
      const resources = window.performance.getEntriesByType("resource") as PerformanceResourceTiming[];
      const resourceMap: Record<string, number> = {};
      for (const res of resources) {
        if (res.initiatorType === "img" || res.name.match(/\.(png|jpe?g|webp|avif|gif|svg)(\?.*)?$/i)) {
          resourceMap[res.name] = res.encodedBodySize || res.decodedBodySize || res.transferSize || 0;
        }
      }

      const allImgs = Array.from(document.querySelectorAll("img"));
      const imgs = exSel ? allImgs.filter(img => !img.closest(exSel)) : allImgs;
      
      return imgs.map((img) => {
        let selector = "img";
        if (img.id) selector = `#${img.id}`;
        else if (img.className && typeof img.className === "string") {
          const first = img.className.trim().split(/\s+/)[0];
          if (first) selector = `img.${first}`;
        }

        const isHero =
          img.classList.contains("hero") ||
          img.closest(".hero, [data-hero], header") !== null ||
          img.clientWidth > 800;

        return {
          src: img.currentSrc || img.src,
          selector,
          isHero,
          perfSize: resourceMap[img.currentSrc || img.src] || 0,
        };
      });
    }, exclusionSel);

    if (domImages.length === 0 && interceptedImages.size === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "not-applicable",
        severity: "info",
        message: "No se identificaron imágenes transferidas en la página.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
      return results;
    }

    const processedUrls = new Set<string>();

    for (const img of domImages) {
      if (!img.src || processedUrls.has(img.src) || img.src.startsWith("data:")) continue;
      processedUrls.add(img.src);

      // Determinar tamaño en bytes (de network capture o performance timing)
      const networkData = interceptedImages.get(img.src);
      const sizeInBytes = networkData?.sizeBytes || img.perfSize;
      if (sizeInBytes <= 0) continue;

      const sizeKB = sizeInBytes / 1024;
      const allowedLimitKB = img.isHero ? heroLimitKB : defaultLimitKB;
      const imageType = img.isHero ? "Hero / Principal" : "Estándar";

      if (sizeKB > allowedLimitKB) {
        results.push({
          ruleId: this.id,
          category: this.category,
          name: "Peso de imagen superior al límite permitido",
          status: "failed",
          severity: sizeKB > allowedLimitKB * 2 ? "high" : "medium",
          message: `La imagen supera el peso máximo configurado para tipo "${imageType}".`,
          url: target.url,
          viewport: viewport.name,
          selector: img.selector,
          expected: `< ${allowedLimitKB} KB`,
          actual: `${formatBytesToKB(sizeInBytes)}`,
          recommendation: `Comprimir y optimizar la imagen con formatos modernos (WebP o AVIF) para reducirla a menos de ${allowedLimitKB} KB.`,
          metadata: {
            imageUrl: img.src,
            imageType,
            sizeBytes: sizeInBytes,
            limitKB: allowedLimitKB,
          },
          timestamp: new Date().toISOString(),
        });
      } else {
        results.push({
          ruleId: this.id,
          category: this.category,
          name: this.name,
          status: "passed",
          severity: "info",
          message: `Imagen dentro del límite de peso permitido (${formatBytesToKB(sizeInBytes)} <= ${allowedLimitKB} KB).`,
          url: target.url,
          viewport: viewport.name,
          selector: img.selector,
          actual: formatBytesToKB(sizeInBytes),
          metadata: { imageUrl: img.src },
          timestamp: new Date().toISOString(),
        });
      }
    }

    return results;
  }
}
