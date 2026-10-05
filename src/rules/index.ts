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
    // Accesibilidad (Manejada centralmente por Axe-core)
    new AxeAuditRule(),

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
