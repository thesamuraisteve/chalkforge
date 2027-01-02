import { THEME_PALETTES, type FormulaElement, type ThemeMode } from '../types.ts';

const DARK_TO_LIGHT_MAP: Record<string, string> = {
  '#ffffff': '#0f172a',
  '#f8fafc': '#0f172a',
  '#f4f7f2': '#0f172a',
  '#f1f5f9': '#0f172a',
  '#e0f2fe': '#0c4a6e',
  '#e2e8f0': '#1e293b',
  '#5eead4': '#0f766e',
  '#2dd4bf': '#0f766e',
  '#38bdf8': '#0369a1',
  '#7dd3fc': '#0369a1',
  '#a78bfa': '#6d28d9',
  '#c084fc': '#7e22ce',
  '#f472b6': '#be185d',
  '#fb7185': '#be123c',
  '#fbbf24': '#b45309',
  '#fcd34d': '#b45309',
  '#fde047': '#a16207',
  '#fef08a': '#a16207',
  '#a3e635': '#3f6212',
  '#34d399': '#047857',
  '#f87171': '#dc2626',
  '#fb923c': '#c2410c',
  '#94a3b8': '#475569'
};

const LIGHT_TO_DARK_MAP: Record<string, string> = {
  '#0f172a': '#f8fafc',
  '#1e293b': '#f1f5f9',
  '#000000': '#f8fafc',
  '#111827': '#f8fafc',
  '#1d4ed8': '#60a5fa',
  '#2563eb': '#60a5fa',
  '#0f766e': '#5eead4',
  '#0369a1': '#38bdf8',
  '#6d28d9': '#a78bfa',
  '#7e22ce': '#c084fc',
  '#be185d': '#f472b6',
  '#b45309': '#fbbf24',
  '#a16207': '#fde047',
  '#3f6212': '#a3e635',
  '#047857': '#34d399'
};

export interface RgbColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

export function isLightTheme(theme: ThemeMode): boolean {
  return THEME_PALETTES[theme].isLight;
}

export function parseColor(input: string): RgbColor | null {
  const s = input.trim().toLowerCase();
  const hex6 = /^#([0-9a-f]{6})$/.exec(s);
  if (hex6) {
    const n = parseInt(hex6[1]!, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const hex3 = /^#([0-9a-f]{3})$/.exec(s);
  if (hex3) {
    const h = hex3[1]!;
    return {
      r: parseInt(h[0]! + h[0]!, 16),
      g: parseInt(h[1]! + h[1]!, 16),
      b: parseInt(h[2]! + h[2]!, 16),
      a: 1
    };
  }
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/.exec(s);
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] !== undefined ? Number(rgba[4]) : 1
    };
  }
  return null;
}

export function relativeLuminance(r: number, g: number, b: number): number {
  const toLinear = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Returns a high-contrast foreground color (#071318 or #ffffff) for an accent hex background.
 */
export function contrastForegroundFor(hex: string): string {
  const rgb = parseColor(hex);
  if (!rgb) return '#07221d';
  const lum = relativeLuminance(rgb.r, rgb.g, rgb.b);
  return lum > 0.36 ? '#071318' : '#ffffff';
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)].map((c) => c.toString(16).padStart(2, '0')).join('')
  );
}

/**
 * Adapts stroke, text, shape, connector, formula, and graph curve colors so they stay
 * crisp and high-contrast across all 5 classroom board themes.
 */
export function adaptColorForTheme(
  color: string,
  theme: ThemeMode,
  role: 'ink' | 'highlighter' = 'ink'
): string {
  const key = color.trim().toLowerCase();
  const light = isLightTheme(theme);

  if (role === 'highlighter') {
    if (light && (key === '#f8fafc' || key === '#ffffff')) {
      return '#cbd5e1';
    }
    return color;
  }

  if (light) {
    const mapped = DARK_TO_LIGHT_MAP[key];
    if (mapped) return mapped;
    const parsed = parseColor(color);
    if (parsed && parsed.a >= 0.85) {
      const lum = relativeLuminance(parsed.r, parsed.g, parsed.b);
      if (lum > 0.56) {
        const factor = lum > 0.82 ? 0.28 : 0.55;
        return rgbToHex(parsed.r * factor, parsed.g * factor, parsed.b * factor);
      }
    }
    return color;
  }

  // Dark themes: slate, chalkboard, blueprint, oled
  const mapped = LIGHT_TO_DARK_MAP[key];
  if (mapped) return mapped;
  const parsed = parseColor(color);
  if (parsed && parsed.a >= 0.85) {
    const lum = relativeLuminance(parsed.r, parsed.g, parsed.b);
    if (lum < 0.08) {
      return '#f1f5f9';
    }
  }
  return color;
}

/**
 * Resolves high-contrast card background, border, badge, and ink colors for Formula widgets
 * across light and dark board themes.
 */
export function resolveFormulaThemeStyle(
  el: FormulaElement,
  theme: ThemeMode
): { color: string; bgColor: string; borderColor: string; badgeColor: string } {
  const ink = adaptColorForTheme(el.color, theme);
  const bgParsed = parseColor(el.bgColor);
  const bgLum = bgParsed ? relativeLuminance(bgParsed.r, bgParsed.g, bgParsed.b) : 0.1;
  const inkRgb = parseColor(ink) ?? { r: 15, g: 118, b: 110, a: 1 };

  if (isLightTheme(theme)) {
    if (bgLum < 0.55) {
      const mix = (c: number) => Math.round(255 * 0.93 + c * 0.07);
      return {
        color: ink,
        bgColor: `rgba(${mix(inkRgb.r)}, ${mix(inkRgb.g)}, ${mix(inkRgb.b)}, 0.96)`,
        borderColor: `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, 0.38)`,
        badgeColor: `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, 0.72)`
      };
    }
    return {
      color: ink,
      bgColor: el.bgColor,
      borderColor: `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, 0.38)`,
      badgeColor: `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, 0.72)`
    };
  }

  // Dark themes (chalkboard, slate, blueprint, oled)
  if (bgLum > 0.55) {
    const base = theme === 'oled' ? 8 : theme === 'blueprint' ? 18 : 16;
    const mixDark = (c: number) => Math.round(base * 0.88 + c * 0.12);
    return {
      color: ink,
      bgColor: `rgba(${mixDark(inkRgb.r)}, ${mixDark(inkRgb.g)}, ${mixDark(inkRgb.b)}, 0.92)`,
      borderColor: `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, 0.45)`,
      badgeColor: `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, 0.68)`
    };
  }

  if (theme === 'oled') {
    return {
      color: ink,
      bgColor: 'rgba(10, 10, 10, 0.96)',
      borderColor: `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, 0.65)`,
      badgeColor: `rgba(${inkRgb.r}, ${inkRgb.g}, ${inkRgb.b}, 0.85)`
    };
  }

  return {
    color: ink,
    bgColor: el.bgColor,
    borderColor: el.borderColor,
    badgeColor: el.borderColor
  };
}
