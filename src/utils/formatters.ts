/**
 * Utilidades para formateo de datos, tamaños y cadenas
 */

export function formatBytesToKB(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  const kb = bytes / 1024;
  return `${kb.toFixed(1)} KB`;
}

export function sanitizeFilename(input: string): string {
  return input
    .replace(/^https?:\/\//, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .substring(0, 100);
}

export function parseHexColor(colorStr: string): string | null {
  if (!colorStr) return null;
  const trimmed = colorStr.trim();
  if (/^#([0-9a-fA-F]{3}){1,2}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }

  // Handle rgb / rgba
  const rgbMatch = trimmed.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1], 10).toString(16).padStart(2, "0");
    const g = parseInt(rgbMatch[2], 10).toString(16).padStart(2, "0");
    const b = parseInt(rgbMatch[3], 10).toString(16).padStart(2, "0");
    return `#${r}${g}${b}`.toUpperCase();
  }

  return null;
}
