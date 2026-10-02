import type { AuditRule } from "../models/rule.js";
import { AxeAuditRule } from "./accessibility/axe.js";
import { AltTextRule } from "./accessibility/alt-text.js";
import { HeadingHierarchyRule } from "./accessibility/headings.js";
import { KeyboardNavigationRule } from "./accessibility/keyboard.js";
import { FontFamilyRule } from "./typography/font-family.js";
import { FontSizeRule } from "./typography/font-size.js";
import { HorizontalOverflowRule } from "./responsive/horizontal-overflow.js";
import { ImageSizeRule } from "./images/image-size.js";
import { ImageFormatRule } from "./images/image-format.js";
import { MenuInteractionRule } from "./interaction/menus.js";
import { LinkIntegrityRule } from "./interaction/links.js";
import { ButtonInteractionRule } from "./interaction/buttons.js";
import { VisualIdentityColorsRule } from "./visual-identity/colors.js";
import { VisualIdentityFontsRule } from "./visual-identity/fonts.js";

export function getAllStandardRules(): AuditRule[] {
  return [
    // Accesibilidad
    new AxeAuditRule(),
    new AltTextRule(),
    new HeadingHierarchyRule(),
    new KeyboardNavigationRule(),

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
    new ButtonInteractionRule(),

    // Identidad Visual
    new VisualIdentityColorsRule(),
    new VisualIdentityFontsRule(),
  ];
}

export * from "./accessibility/axe.js";
export * from "./accessibility/alt-text.js";
export * from "./accessibility/headings.js";
export * from "./accessibility/keyboard.js";
export * from "./typography/font-family.js";
export * from "./typography/font-size.js";
export * from "./responsive/horizontal-overflow.js";
export * from "./images/image-size.js";
export * from "./images/image-format.js";
export * from "./interaction/menus.js";
export * from "./interaction/links.js";
export * from "./interaction/buttons.js";
export * from "./visual-identity/colors.js";
export * from "./visual-identity/fonts.js";
