import type { AuditResult } from "../../models/audit-result.js";
import type { AuditContext, AuditRule } from "../../models/rule.js";
import { buildExclusionSelector } from "../../core/exclusion-helper.js";

export class FontSizeRule implements AuditRule {
  readonly id = "typography.font-size";
  readonly name = "Tamaños Mínimos de Tipografía";
  readonly category = "typography";
  readonly description = "Verifica que el texto general, botones, enlaces, títulos y menús cumplan con los tamaños mínimos configurados";

  async run(context: AuditContext): Promise<AuditResult[]> {
    const results: AuditResult[] = [];
    const { page, target, viewport, config } = context;

    const minSizes = config.typography?.minimumFontSize || {
      body: 16,
      button: 14,
      navigation: 14,
      heading: 18,
    };

    const minHeading = minSizes.heading || 18;
    const minButton = minSizes.button || 14;
    const minNav = minSizes.navigation || 14;
    const minBody = minSizes.body || 16;
    
    const exclusionSel = buildExclusionSelector(context.exclusions, this.category);

    const evaluation = (await page.evaluate(`
      (() => {
        const exSel = ${exclusionSel ? `"${exclusionSel}"` : "null"};
        const thresholds = {
          heading: ${minHeading},
          button: ${minButton},
          navigation: ${minNav},
          body: ${minBody}
        };
        const issues = [];
        const getSelector = (el) => {
          if (el.id) return '#' + el.id;
          if (el.className && typeof el.className === 'string') {
            const first = el.className.trim().split(/\\s+/)[0];
            if (first) return el.tagName.toLowerCase() + '.' + first;
          }
          return el.tagName.toLowerCase();
        };

        // 1. Validar headings
        const allHeadings = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'));
        const headings = exSel ? allHeadings.filter(el => !el.closest(exSel)) : allHeadings;
        for (const h of headings) {
          const text = (h.textContent || '').trim();
          if (!text) continue;
          const style = window.getComputedStyle(h);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const fontSize = parseFloat(style.fontSize);
          if (fontSize < thresholds.heading) {
            issues.push({
              type: 'heading',
              selector: getSelector(h),
              foundPx: Math.round(fontSize),
              expectedPx: thresholds.heading,
              text: text.substring(0, 40),
              html: h.outerHTML.substring(0, 150)
            });
            if (issues.length >= 10) break;
          }
        }

        // 2. Validar botones
        const allButtons = Array.from(document.querySelectorAll("button, [role='button'], input[type='submit']"));
        const buttons = exSel ? allButtons.filter(el => !el.closest(exSel)) : allButtons;
        for (const btn of buttons) {
          const text = (btn.textContent || btn.value || '').trim();
          if (!text) continue;
          const style = window.getComputedStyle(btn);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const fontSize = parseFloat(style.fontSize);
          if (fontSize < thresholds.button) {
            issues.push({
              type: 'button',
              selector: getSelector(btn),
              foundPx: Math.round(fontSize),
              expectedPx: thresholds.button,
              text: text.substring(0, 40),
              html: btn.outerHTML.substring(0, 150)
            });
            if (issues.length >= 15) break;
          }
        }

        // 3. Validar navegación
        const allNavLinks = Array.from(document.querySelectorAll("nav a, [role='navigation'] a"));
        const navLinks = exSel ? allNavLinks.filter(el => !el.closest(exSel)) : allNavLinks;
        for (const a of navLinks) {
          const text = (a.textContent || '').trim();
          if (!text) continue;
          const style = window.getComputedStyle(a);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const fontSize = parseFloat(style.fontSize);
          if (fontSize < thresholds.navigation) {
            issues.push({
              type: 'navigation',
              selector: getSelector(a),
              foundPx: Math.round(fontSize),
              expectedPx: thresholds.navigation,
              text: text.substring(0, 40),
              html: a.outerHTML.substring(0, 150)
            });
            if (issues.length >= 20) break;
          }
        }

        // 4. Validar texto general
        const allParagraphs = Array.from(document.querySelectorAll('main p, article p, section p, p')).slice(0, 30);
        const paragraphs = exSel ? allParagraphs.filter(el => !el.closest(exSel)) : allParagraphs;
        for (const p of paragraphs) {
          const text = (p.textContent || '').trim();
          if (text.length < 15) continue;
          const style = window.getComputedStyle(p);
          if (style.display === 'none' || style.visibility === 'hidden') continue;
          const fontSize = parseFloat(style.fontSize);
          if (fontSize < thresholds.body) {
            issues.push({
              type: 'body',
              selector: getSelector(p),
              foundPx: Math.round(fontSize),
              expectedPx: thresholds.body,
              text: text.substring(0, 40),
              html: p.outerHTML.substring(0, 150)
            });
            if (issues.length >= 25) break;
          }
        }

        return issues;
      })()
    `)) as Array<{
      type: string;
      selector: string;
      foundPx: number;
      expectedPx: number;
      text: string;
      html: string;
    }>;

    for (const issue of evaluation) {
      results.push({
        ruleId: `${this.id}.${issue.type}`,
        category: this.category,
        name: `Tamaño de fuente insuficiente en ${issue.type}`,
        status: "failed",
        severity: issue.type === "body" || issue.type === "heading" ? "medium" : "low",
        message: `El elemento (${issue.type}) tiene un tamaño de fuente de ${issue.foundPx}px, inferior al mínimo esperado de ${issue.expectedPx}px.`,
        url: target.url,
        viewport: viewport.name,
        selector: issue.selector,
        htmlSnippet: issue.html,
        expected: `>= ${issue.expectedPx}px`,
        actual: `${issue.foundPx}px`,
        recommendation: `Aumentar el font-size de ${issue.selector} a un mínimo de ${issue.expectedPx}px para garantizar legibilidad en ${viewport.name}.`,
        metadata: { sampleText: issue.text },
        timestamp: new Date().toISOString(),
      });
    }

    if (results.length === 0) {
      results.push({
        ruleId: this.id,
        category: this.category,
        name: this.name,
        status: "passed",
        severity: "info",
        message: `Todos los textos evaluados cumplen con los tamaños mínimos definidos (Body: ${minSizes.body}px, Títulos: ${minSizes.heading}px, Botones: ${minSizes.button}px, Nav: ${minSizes.navigation}px).`,
        url: target.url,
        viewport: viewport.name,
        timestamp: new Date().toISOString(),
      });
    }

    return results;
  }
}
