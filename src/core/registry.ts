import type { AppConfig } from "../models/config.js";
import type { AuditRule } from "../models/rule.js";

export class RuleRegistry {
  private rules: Map<string, AuditRule> = new Map();

  register(rule: AuditRule): void {
    if (this.rules.has(rule.id)) {
      console.warn(`[RuleRegistry] La regla "${rule.id}" ya está registrada. Sobrescribiendo.`);
    }
    this.rules.set(rule.id, rule);
  }

  registerMany(rules: AuditRule[]): void {
    for (const rule of rules) {
      this.register(rule);
    }
  }

  getAllRules(): AuditRule[] {
    return Array.from(this.rules.values());
  }

  getActiveRules(config: AppConfig, filterCategory?: string): AuditRule[] {
    return Array.from(this.rules.values()).filter((rule) => {
      // Si se filtra por categoría desde CLI
      if (filterCategory && rule.category.toLowerCase() !== filterCategory.toLowerCase()) {
        return false;
      }

      // Verificar si está habilitada en config.rules
      const categoryToggles = config.rules[rule.category] as Record<string, boolean | string[] | undefined> | undefined;
      if (!categoryToggles) {
        return true; // Si la categoría no está en rules.yaml, se activa por defecto
      }

      // Caso especial: si accessibility.axeRules viene explícitamente vacío ([]), desactivar axe
      if (
        rule.id === "accessibility.axe" &&
        Array.isArray(categoryToggles.axeRules) &&
        categoryToggles.axeRules.length === 0
      ) {
        return false;
      }

      // Mapeo id de regla a toggle (ej. "accessibility.alt-text" -> "altText" o "alt-text")
      const subKey = rule.id.split(".")[1] || rule.id;
      const camelKey = subKey.replace(/-([a-z])/g, (_, g) => g.toUpperCase());

      if (categoryToggles[camelKey] !== undefined) {
        return Boolean(categoryToggles[camelKey]);
      }
      if (categoryToggles[subKey] !== undefined) {
        return Boolean(categoryToggles[subKey]);
      }

      return true;
    });
  }
}
