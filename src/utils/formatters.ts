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

  // #RGB -> #RRGGBB
  const hex3 = trimmed.match(/^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/);
  if (hex3) {
    return `#${hex3[1]}${hex3[1]}${hex3[2]}${hex3[2]}${hex3[3]}${hex3[3]}`.toUpperCase();
  }

  // #RRGGBB or #RRGGBBAA -> #RRGGBB
  const hex6or8 = trimmed.match(/^#([0-9a-fA-F]{6})(?:[0-9a-fA-F]{2})?$/);
  if (hex6or8) {
    return `#${hex6or8[1]}`.toUpperCase();
  }

  // Handle rgb(r, g, b), rgba(r, g, b, a), and space-separated rgb(r g b / a)
  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})\s*[,\s]\s*(\d{1,3})(?:\s*[,/]\s*(?:0?\.\d+|1(?:\.0+)?|0|\d{1,3}%))?\s*\)$/i
  );
  if (rgbMatch) {
    const rNum = parseInt(rgbMatch[1], 10);
    const gNum = parseInt(rgbMatch[2], 10);
    const bNum = parseInt(rgbMatch[3], 10);
    if (rNum > 255 || gNum > 255 || bNum > 255) return null;
    const r = rNum.toString(16).padStart(2, "0");
    const g = gNum.toString(16).padStart(2, "0");
    const b = bNum.toString(16).padStart(2, "0");
    return `#${r}${g}${b}`.toUpperCase();
  }

  return null;
}
