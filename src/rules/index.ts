import type { AuditRule } from "../models/rule.js";
import { AxeAuditRule } from "./accessibility/axe.js";
import { FontFamilyRule } from "./typography/font-family.js";
import { FontSizeRule } from "./typography/font-size.js";
import { HorizontalOverflowRule } from "./responsive/horizontal-overflow.js";
import { ImageSizeRule } from "./images/image-size.js";
import { ImageFormatRule } from "./images/image-format.js";
import { MenuInteractionRule } from "./interaction/menus.js";
import { LinkIntegrityRule } from "./interaction/links.js";
import { VisualIdentityColorsRule } from "./visual-identity/colors.js";

export function getAllStandardRules(): AuditRule[] {
  return [
    // Accesibilidad (Axe-core configurado atómicamente)
    new AxeAuditRule("accessibility.altText", "Texto Alternativo en Imágenes", "Verifica atributos alt (Axe-core)", ["image-alt"]),
    new AxeAuditRule("accessibility.colorContrast", "Contraste de Color", "Verifica el contraste mínimo de color (Axe-core)", ["color-contrast"]),
    new AxeAuditRule("accessibility.headings", "Jerarquía de Encabezados", "Verifica estructura y orden de encabezados H1-H6 (Axe-core)", ["heading-order", "page-has-heading-one", "empty-heading"]),
    new AxeAuditRule("accessibility.keyboard", "Navegación por Teclado y Foco", "Verifica tabindex y foco visible (Axe-core)", ["tabindex", "accesskeys", "bypass", "region", "focus-visible", "button-name", "link-name"]),

    // Tipografía
    new FontFamilyRule(),
    new FontSizeRule(),

    // Responsive
    new HorizontalOverflowRule(),

    // Imágenes
    new ImageSizeRule(),
    new ImageFormatRule(),

    // Interacción
    new MenuInteractionRule(),
    new LinkIntegrityRule(),

    // Identidad Visual
    new VisualIdentityColorsRule(),
  ];
}

export * from "./accessibility/axe.js";
export * from "./typography/font-family.js";
export * from "./typography/font-size.js";
export * from "./responsive/horizontal-overflow.js";
export * from "./images/image-size.js";
export * from "./images/image-format.js";
export * from "./interaction/menus.js";
export * from "./interaction/links.js";
export * from "./visual-identity/colors.js";
