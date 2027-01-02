import {
  THEME_PALETTES,
  isValidThemeMode,
  type AddonId,
  type FontStyleMode,
  type GridSizeOption,
  type ThemeMode,
  type WorkspaceSettings
} from '../types.ts';
import { contrastForegroundFor } from '../engine/colors.ts';

export const WORKSPACE_STORAGE_KEY = 'chalkforge.workspace.v3';

export interface ThemeMeta {
  id: ThemeMode;
  name: string;
  tagline: string;
  swatchBg: string;
  swatchAccent: string;
  swatchInk: string;
  defaultAccent: string;
}

export const BOARD_THEMES: ThemeMeta[] = [
  {
    id: 'slate',
    name: 'Midnight Slate',
    tagline: 'Modern dark studio',
    swatchBg: '#0f172a',
    swatchAccent: '#38bdf8',
    swatchInk: '#f8fafc',
    defaultAccent: '#38bdf8'
  },
  {
    id: 'chalkboard',
    name: 'Classic Chalkboard',
    tagline: 'Deep slate-green blackboard & warm chalk',
    swatchBg: '#131d19',
    swatchAccent: '#5eead4',
    swatchInk: '#f4f7f2',
    defaultAccent: '#5eead4'
  },
  {
    id: 'classroom',
    name: 'Classroom Paper',
    tagline: 'Crisp high-contrast light whiteboard',
    swatchBg: '#f8fafc',
    swatchAccent: '#2563eb',
    swatchInk: '#0f172a',
    defaultAccent: '#2563eb'
  },
  {
    id: 'blueprint',
    name: 'Engineering Blueprint',
    tagline: 'Deep cobalt technical drafting grid',
    swatchBg: '#0b1e3d',
    swatchAccent: '#38bdf8',
    swatchInk: '#e0f2fe',
    defaultAccent: '#38bdf8'
  },
  {
    id: 'oled',
    name: 'High-Contrast OLED',
    tagline: 'Pure black accessibility mode',
    swatchBg: '#000000',
    swatchAccent: '#facc15',
    swatchInk: '#ffffff',
    defaultAccent: '#facc15'
  }
];

export const ACCENT_PRESETS = [
  { label: 'Mint Chalk', hex: '#5eead4' },
  { label: 'Sky Cyan', hex: '#38bdf8' },
  { label: 'Cobalt Blue', hex: '#2563eb' },
  { label: 'Violet', hex: '#a78bfa' },
  { label: 'Rose Pink', hex: '#f472b6' },
  { label: 'Amber Gold', hex: '#facc15' },
  { label: 'Emerald', hex: '#34d399' },
  { label: 'Coral', hex: '#fb7185' }
];

export const GRID_SIZE_OPTIONS: GridSizeOption[] = [16, 24, 32, 48];

export const FONT_STYLE_META: Record<FontStyleMode, { label: string; cssFamily: string }> = {
  sans: {
    label: 'Clean Sans',
    cssFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
  },
  chalk: {
    label: 'Chalk / Handwritten',
    cssFamily: '"Segoe Print", "Bradley Hand", "Comic Sans MS", "Chalkboard SE", cursive, sans-serif'
  },
  mono: {
    label: 'Technical Mono',
    cssFamily: 'ui-monospace, "Cascadia Code", "SFMono-Regular", Menlo, Consolas, monospace'
  }
};

export const ALL_ADDON_IDS: AddonId[] = [
  'scientific-calculator',
  'classroom-timer',
  'stem-formulas',
  'data-chart-builder',
  'code-stencils',
  'live-poll'
];

export function createDefaultWorkspaceSettings(): WorkspaceSettings {
  return {
    theme: 'chalkboard',
    accentColor: THEME_PALETTES.chalkboard.selectionColor,
    gridSize: 32,
    snapToGrid: false,
    smartGuides: true,
    strokeSmoothing: 60,
    fontStyle: 'sans',
    showMinimap: true,
    showToolLabels: false,
    enabledAddons: {
      'scientific-calculator': true,
      'classroom-timer': true,
      'stem-formulas': true,
      'data-chart-builder': true,
      'code-stencils': true,
      'live-poll': true
    }
  };
}

function isValidGridSize(val: unknown): val is GridSizeOption {
  return val === 16 || val === 24 || val === 32 || val === 48;
}

function isValidFontStyle(val: unknown): val is FontStyleMode {
  return val === 'sans' || val === 'chalk' || val === 'mono';
}

function isValidHex(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

export function sanitizeWorkspaceSettings(input: Partial<WorkspaceSettings> | null | undefined): WorkspaceSettings {
  const defaults = createDefaultWorkspaceSettings();
  if (!input || typeof input !== 'object') return defaults;

  const theme: ThemeMode = isValidThemeMode(input.theme) ? input.theme : defaults.theme;
  const accentColor = isValidHex(input.accentColor)
    ? input.accentColor
    : THEME_PALETTES[theme].selectionColor;
  const gridSize: GridSizeOption = isValidGridSize(input.gridSize) ? input.gridSize : defaults.gridSize;
  const strokeSmoothing =
    typeof input.strokeSmoothing === 'number' && Number.isFinite(input.strokeSmoothing)
      ? Math.max(0, Math.min(100, Math.round(input.strokeSmoothing)))
      : defaults.strokeSmoothing;
  const fontStyle: FontStyleMode = isValidFontStyle(input.fontStyle) ? input.fontStyle : defaults.fontStyle;

  const enabledAddons = { ...defaults.enabledAddons };
  if (input.enabledAddons && typeof input.enabledAddons === 'object') {
    for (const id of ALL_ADDON_IDS) {
      if (typeof input.enabledAddons[id] === 'boolean') {
        enabledAddons[id] = input.enabledAddons[id];
      }
    }
  }

  return {
    theme,
    accentColor,
    gridSize,
    snapToGrid: typeof input.snapToGrid === 'boolean' ? input.snapToGrid : defaults.snapToGrid,
    smartGuides: typeof input.smartGuides === 'boolean' ? input.smartGuides : defaults.smartGuides,
    strokeSmoothing,
    fontStyle,
    showMinimap: typeof input.showMinimap === 'boolean' ? input.showMinimap : defaults.showMinimap,
    showToolLabels: typeof input.showToolLabels === 'boolean' ? input.showToolLabels : defaults.showToolLabels,
    enabledAddons
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export function loadWorkspaceSettings(storage?: StorageLike | null): WorkspaceSettings {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return createDefaultWorkspaceSettings();
    const raw = store.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return createDefaultWorkspaceSettings();
    const parsed = JSON.parse(raw) as Partial<WorkspaceSettings>;
    return sanitizeWorkspaceSettings(parsed);
  } catch {
    return createDefaultWorkspaceSettings();
  }
}

export function saveWorkspaceSettings(
  settings: WorkspaceSettings,
  storage?: StorageLike | null
): void {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store) return;
    store.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function resetWorkspaceSettings(storage?: StorageLike | null): WorkspaceSettings {
  const defaults = createDefaultWorkspaceSettings();
  saveWorkspaceSettings(defaults, storage);
  return defaults;
}

export function getBoardFontFamily(style: FontStyleMode): string {
  return FONT_STYLE_META[style].cssFamily;
}

export function applyWorkspaceSettingsToDocument(settings: WorkspaceSettings): void {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.dataset.theme = settings.theme;
  html.style.setProperty('--cf-accent', settings.accentColor);
  html.style.setProperty('--cf-accent-fg', contrastForegroundFor(settings.accentColor));
  html.style.setProperty('--cf-board-font', getBoardFontFamily(settings.fontStyle));
}
