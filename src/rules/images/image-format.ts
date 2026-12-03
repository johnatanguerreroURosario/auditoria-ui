import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class ImageFormatRule implements AuditRule {
  readonly id = "images.format";
  readonly name = "Formatos de Imagen y Optimización";
  readonly category = "images";
  readonly description = "Verifica los formatos de imagen utilizados y recomienda formatos modernos (WebP, AVIF) para fotos de gran tamaño";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport, config, interceptedImages } = context;

    const allowedFormats = (config.images?.allowedFormats || ["webp", "avif", "jpeg", "jpg", "png", "svg"]).map(
      (f) => f.toLowerCase()
    );

    const exclusionSel = buildExclusionSelector(context.exclusions, this.category);

    const images = await page.evaluate((exSel) => {
      const allImgs = Array.from(document.querySelectorAll("img"));
      const imgs = exSel ? allImgs.filter(img => !img.closest(exSel)) : allImgs;
      return imgs.map((img) => {
        let selector = "img";
        if (img.id) selector = `#${img.id}`;
        else if (img.className && typeof img.className === "string") {
          const first = img.className.trim().split(/\s+/)[0];
          if (first) selector = `img.${first}`;
        }

        const src = img.currentSrc || img.src || "";
        return {
          src,
          selector,
          width: img.naturalWidth || img.clientWidth,
          height: img.naturalHeight || img.clientHeight,
        };
      });
    }, exclusionSel);

    const seenUrls = new Set<string>();

    for (const img of images) {
      if (!img.src || seenUrls.has(img.src) || img.src.startsWith("data:")) continue;
      seenUrls.add(img.src);

      // Determinar formato por extensión o Content-Type
      let format = "unknown";
      const match = img.src.match(/\.(png|jpe?g|webp|avif|svg|gif|bmp)(\?.*)?$/i);
      if (match) {
        format = match[1].toLowerCase().replace("jpeg", "jpg");
      } else {
        const net = interceptedImages.get(img.src);
        if (net?.contentType) {
          const ctMatch = net.contentType.match(/image\/(png|jpe?g|webp|avif|svg\+xml|gif|bmp|tiff)/i);
          if (ctMatch) {
            format = ctMatch[1].replace("svg+xml", "svg").replace("jpeg", "jpg");
          }
        }
      }

      if (format === "unknown") continue;

      // 1. Formato no permitido en absoluto (ej. bmp, tiff)
      const isAllowed = allowedFormats.some((af) => af === format || (af === "jpeg" && format === "jpg"));
      if (!isAllowed) {
        results.push({
          ruleId: `${this.id}.disallowed`,
          category: this.category,
          name: `Formato de imagen no permitido: .${format}`,
          status: "failed",
          severity: "medium",
          message: `La imagen utiliza el formato "${format}", que no está en la lista de formatos autorizados.`,
          url: target.url,
          viewport: viewport.name,
          selector: img.selector,
          expected: `Formatos permitidos: ${allowedFormats.join(", ")}`,
          actual: `.${format}`,
          recommendation: "Convertir la imagen a WebP, AVIF, JPEG, PNG o SVG según corresponda.",
          metadata: { imageUrl: img.src, format },
          timestamp: new Date().toISOString(),
        });
        continue;
      }

      // 2. Recomendación de modern formats para PNGs fotográficos o JPEGs pesados
      const netCapture = interceptedImages.get(img.src);
      const isLarge = (netCapture?.sizeBytes || 0) > 150 * 1024; // > 150 KB
      if ((format === "png" || format === "jpg") && isLarge) {
        results.push({
          ruleId: `${this.id}.modern-format-recommended`,
          category: this.category,
          name: "Oportunidad de compresión con formato moderno (WebP / AVIF)",
          status: "warning",
          severity: "low",
          message: `La imagen en formato .${format} tiene un peso considerable. Servirla en WebP o AVIF podría reducir su tamaño entre un 30% y 70%.`,
          url: target.url,
          viewport: viewport.name,
          selector: img.selector,
          expected: "Formato moderno WebP o AVIF",
          actual: `.${format}`,
          recommendation: "Configurar generación de imágenes en formato WebP o AVIF mediante etiquetas <picture> con fallback.",
          metadata: { imageUrl: img.src, format, sizeBytes: netCapture?.sizeBytes },
          timestamp: new Date().toISOString(),
        });
      }
    }

    if (results.length === 0 && images.length > 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: "Todos los formatos de imagen analizados son válidos y cumplen con las recomendaciones.",
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
