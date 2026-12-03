import * as fs from "node:fs";
import * as path from "node:path";
import yaml from "js-yaml";
import type {
  AppConfig,
  ExclusionsConfig,
  ImagesSettings,
  RulesToggleConfig,
  TypographySettings,
  UrlTarget,
  ViewportConfig,
  VisualIdentityConfig,
} from "../models/config.js";

export interface LoadConfigOptions {
  configDir?: string;
  overrideUrl?: string;
  overrideCategory?: string;
}

export function loadConfiguration(options: LoadConfigOptions = {}): AppConfig {
  const baseDir = options.configDir || path.resolve(process.cwd(), "config");

  // 1. Cargar urls.yaml
  const urlsPath = path.join(baseDir, "urls.yaml");
  let urlsData: { project?: { name?: string }; urls?: Array<string | UrlTarget> } = {};
  if (fs.existsSync(urlsPath)) {
    urlsData = (yaml.load(fs.readFileSync(urlsPath, "utf-8")) as typeof urlsData) || {};
  }

  // Normalizar lista de URLs
  const rawUrls = urlsData.urls || [];
  let normalizedUrls: UrlTarget[] = rawUrls.map((item) => {
    if (typeof item === "string") {
      return { url: item, name: item, type: "general" };
    }
    return {
      url: item.url,
      name: item.name || item.url,
      type: item.type || "general",
    };
  });

  // Si se pasa --url por CLI, sobrescribir
  if (options.overrideUrl) {
    normalizedUrls = [{ url: options.overrideUrl, name: "CLI Target", type: "custom" }];
  }

  // 2. Cargar viewports.yaml
  const viewportsPath = path.join(baseDir, "viewports.yaml");
  let viewportsData: { viewports?: ViewportConfig[] } = {};
  if (fs.existsSync(viewportsPath)) {
    viewportsData = (yaml.load(fs.readFileSync(viewportsPath, "utf-8")) as typeof viewportsData) || {};
  }
  const viewports: ViewportConfig[] = viewportsData.viewports || [
    { name: "desktop", width: 1440, height: 900 },
    { name: "tablet", width: 768, height: 1024 },
    { name: "mobile", width: 390, height: 844 },
  ];

  // 3. Cargar rules.yaml
  const rulesPath = path.join(baseDir, "rules.yaml");
  let rulesData: {
    rules?: RulesToggleConfig;
    typography?: TypographySettings;
    images?: ImagesSettings;
    headings?: { allowMultipleH1: boolean };
  } = {};
  if (fs.existsSync(rulesPath)) {
    rulesData = (yaml.load(fs.readFileSync(rulesPath, "utf-8")) as typeof rulesData) || {};
  }

  const rules: RulesToggleConfig = rulesData.rules || {
    accessibility: { axe: true, altText: true, headings: true, keyboard: true },
    typography: { fontFamily: true, fontSize: true },
    responsive: { horizontalOverflow: true },
    images: { maxSize: true, format: true },
    interaction: { menus: true, links: true, buttons: true },
    visualIdentity: { colors: true, fonts: true },
  };

  const typography: TypographySettings = rulesData.typography || {
    minimumFontSize: {
      body: 16,
      button: 14,
      navigation: 14,
      heading: 18,
    },
  };

  const images: ImagesSettings = rulesData.images || {
    maxSize: { default: 300, hero: 500 },
    allowedFormats: ["webp", "avif", "jpeg", "jpg", "png", "svg"],
  };

  const headings = rulesData.headings || { allowMultipleH1: false };

  // 4. Cargar visual-identity.yaml
  const viPath = path.join(baseDir, "visual-identity.yaml");
  let viData: { visualIdentity?: VisualIdentityConfig } = {};
  if (fs.existsSync(viPath)) {
    viData = (yaml.load(fs.readFileSync(viPath, "utf-8")) as typeof viData) || {};
  }

  const visualIdentity: VisualIdentityConfig = viData.visualIdentity || {
    colors: {
      primary: ["#400109", "#77001A", "#D1001E"],
      secondary: ["#91C7E2", "#D6A75B", "#FFF9EB"],
      text: ["#000000", "#FFFFFF"],
    },
    fonts: {
      allowed: [
        "Carlito",
        "Montserrat",
        "Nunito",
        "Roboto",
        "Greed Condensed",
        "Faculty Glyphic",
        "Faculty Glyphic UR",
        "Studio Feixen Sans",
      ],
    },
    borderRadius: {
      allowed: [0, 4, 8, 12, 16, 9999],
    },
  };

  // 5. Cargar exclusions.yaml
  const exclusionsPath = path.join(baseDir, "exclusions.yaml");
  let exclusionsData: { exclusions?: Partial<ExclusionsConfig> } = {};
  if (fs.existsSync(exclusionsPath)) {
    exclusionsData = (yaml.load(fs.readFileSync(exclusionsPath, "utf-8")) as typeof exclusionsData) || {};
  }

  const rawExclusions = exclusionsData.exclusions || {};
  const exclusions: ExclusionsConfig = {
    global: Array.isArray(rawExclusions.global) ? rawExclusions.global : [],
    ...Object.fromEntries(
      Object.entries(rawExclusions)
        .filter(([key]) => key !== "global")
        .map(([key, val]) => [key, Array.isArray(val) ? val : []])
    ),
  };

  return {
    project: {
      name: urlsData.project?.name || "Auditoría Portal Web",
    },
    urls: normalizedUrls,
    viewports,
    rules,
    typography,
    images,
    headings,
    visualIdentity,
    exclusions,
  };
}
