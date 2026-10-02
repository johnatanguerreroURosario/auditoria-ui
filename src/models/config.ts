export interface UrlTarget {
  url: string;
  name?: string;
  type?: "landing" | "listing" | "detail" | "form" | "informational" | string;
}

export interface ViewportConfig {
  name: string;
  width: number;
  height: number;
}

export interface TypographySettings {
  minimumFontSize: {
    body: number;
    button: number;
    navigation: number;
    heading: number;
    [key: string]: number;
  };
}

export interface ImagesSettings {
  maxSize: {
    default: number; // in KB
    hero?: number;   // in KB
    [key: string]: number | undefined;
  };
  allowedFormats: string[];
}

export interface HeadingsSettings {
  allowMultipleH1: boolean;
}

export interface VisualIdentityConfig {
  colors: {
    primary: string[];
    secondary: string[];
    text: string[];
    [key: string]: string[];
  };
  fonts: {
    allowed: string[];
  };
  borderRadius?: {
    allowed: number[];
  };
}

/**
 * Selectores CSS (clases, IDs, elementos) que el motor de auditoría
 * debe omitir completamente al evaluar las reglas.
 *
 * - `global`       → aplicado en TODAS las reglas
 * - Por categoría → aplicado solo en las reglas de esa categoría
 *
 * Ejemplos válidos: `.header__top`, `#cookie-banner`, `iframe`, `.footer__bottom > p`
 */
export interface ExclusionsConfig {
  /** Excluidos de todas las categorías */
  global: string[];
  /** Excluidos solo de reglas de accesibilidad */
  accessibility?: string[];
  /** Excluidos solo de reglas de tipografía */
  typography?: string[];
  /** Excluidos solo de reglas de identidad visual */
  visualIdentity?: string[];
  /** Excluidos solo de reglas de imágenes */
  images?: string[];
  /** Excluidos solo de reglas de interacción */
  interaction?: string[];
  /** Excluidos solo de reglas responsive */
  responsive?: string[];
  /** Excluidos ad-hoc por cualquier otra categoría */
  [category: string]: string[] | undefined;
}

export interface RulesToggleConfig {
  accessibility?: {
    axe?: boolean;
    altText?: boolean;
    headings?: boolean;
    keyboard?: boolean;
    [key: string]: boolean | undefined;
  };
  typography?: {
    fontFamily?: boolean;
    fontSize?: boolean;
    [key: string]: boolean | undefined;
  };
  responsive?: {
    horizontalOverflow?: boolean;
    [key: string]: boolean | undefined;
  };
  images?: {
    maxSize?: boolean;
    format?: boolean;
    [key: string]: boolean | undefined;
  };
  interaction?: {
    menus?: boolean;
    links?: boolean;
    buttons?: boolean;
    [key: string]: boolean | undefined;
  };
  visualIdentity?: {
    colors?: boolean;
    fonts?: boolean;
    [key: string]: boolean | undefined;
  };
  [category: string]: Record<string, boolean | undefined> | undefined;
}

export interface AppConfig {
  project: {
    name: string;
  };
  urls: UrlTarget[];
  viewports: ViewportConfig[];
  rules: RulesToggleConfig;
  typography: TypographySettings;
  images: ImagesSettings;
  headings: HeadingsSettings;
  visualIdentity: VisualIdentityConfig;
  /** Selectores a omitir durante la auditoría (global y por categoría) */
  exclusions: ExclusionsConfig;
}
