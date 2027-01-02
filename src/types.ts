export type ThemeMode = 'slate' | 'chalkboard' | 'classroom' | 'blueprint' | 'oled';

export type BackgroundPattern = 'dots' | 'grid' | 'ruled' | 'isometric' | 'blank';

export type FontStyleMode = 'sans' | 'chalk' | 'mono';

export type GridSizeOption = 16 | 24 | 32 | 48;

export type AddonId =
  | 'scientific-calculator'
  | 'classroom-timer'
  | 'stem-formulas'
  | 'data-chart-builder'
  | 'code-stencils'
  | 'live-poll';

export type ToolType =
  | 'select'
  | 'pen'
  | 'highlighter'
  | 'eraser'
  | 'rect'
  | 'ellipse'
  | 'diamond'
  | 'line'
  | 'arrow'
  | 'text'
  | 'sticky'
  | 'graph'
  | 'formula'
  | 'laser';

export type ShapeKind = 'rect' | 'ellipse' | 'diamond';
export type ConnectorKind = 'line' | 'arrow';
export type AnchorSide = 'top' | 'right' | 'bottom' | 'left' | 'center';

export type ResizeHandle =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'start'
  | 'end';

export interface Point {
  x: number;
  y: number;
}

export interface StrokePoint {
  x: number;
  y: number;
  t: number;
  pressure?: number;
}

export interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface AnchorRef {
  elementId: string;
  side: AnchorSide;
}

export interface AlignmentGuide {
  orientation: 'vertical' | 'horizontal';
  pos: number;
  from: number;
  to: number;
}

export interface BaseElement {
  id: string;
  type: string;
  createdAt: number;
  locked?: boolean;
}

export interface StrokeElement extends BaseElement {
  type: 'stroke';
  tool: 'pen' | 'highlighter';
  points: StrokePoint[];
  color: string;
  width: number;
  opacity: number;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  shape: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  label: string;
  fontSize: number;
}

export interface ConnectorElement extends BaseElement {
  type: 'connector';
  kind: ConnectorKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  startAnchor?: AnchorRef;
  endAnchor?: AnchorRef;
  strokeColor: string;
  strokeWidth: number;
  dashed: boolean;
}

export interface TextElement extends BaseElement {
  type: 'text';
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  fontSize: number;
  color: string;
}

export interface StickyElement extends BaseElement {
  type: 'sticky';
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  color: string;
  textColor: string;
  fontSize: number;
}

export interface GraphFunction {
  id: string;
  expression: string;
  color: string;
  visible: boolean;
  label?: string;
}

export interface GraphElement extends BaseElement {
  type: 'graph';
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  functions: GraphFunction[];
  showGrid: boolean;
  showIntersections: boolean;
  inspectX: number | null;
}

export interface FormulaElement extends BaseElement {
  type: 'formula';
  x: number;
  y: number;
  w: number;
  h: number;
  source: string;
  fontSize: number;
  color: string;
  bgColor: string;
  borderColor: string;
}

export interface TableElement extends BaseElement {
  type: 'table';
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  headers: string[];
  rows: string[][];
  accentColor: string;
}

export interface ChartDatum {
  label: string;
  value: number;
  color: string;
}

export interface ChartElement extends BaseElement {
  type: 'chart';
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  chartKind: 'bar' | 'horizontal-bar';
  items: ChartDatum[];
  accentColor: string;
}

export interface CodeElement extends BaseElement {
  type: 'code';
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  language: string;
  code: string;
  fontSize: number;
}

export type BoardElement =
  | StrokeElement
  | ShapeElement
  | ConnectorElement
  | TextElement
  | StickyElement
  | GraphElement
  | FormulaElement
  | TableElement
  | ChartElement
  | CodeElement;

export interface Slide {
  id: string;
  title: string;
  background: BackgroundPattern;
  camera: Camera;
  elements: BoardElement[];
  createdAt: number;
}

export interface LessonDocument {
  version: 1;
  title: string;
  theme: ThemeMode;
  activeSlideId: string;
  slides: Slide[];
  updatedAt: number;
}

export interface LaserPoint {
  x: number;
  y: number;
  t: number;
}

export interface RulerState {
  visible: boolean;
  x: number;
  y: number;
  angle: number; // radians
  length: number; // world px
}

export interface ProtractorState {
  visible: boolean;
  x: number;
  y: number;
  angle: number; // radians
  radius: number; // world px
}

export interface GeometryOverlayState {
  ruler: RulerState;
  protractor: ProtractorState;
}

export interface WorkspaceSettings {
  theme: ThemeMode;
  accentColor: string;
  gridSize: GridSizeOption;
  snapToGrid: boolean;
  smartGuides: boolean;
  strokeSmoothing: number; // 0..100
  fontStyle: FontStyleMode;
  showMinimap: boolean;
  showToolLabels: boolean;
  enabledAddons: Record<AddonId, boolean>;
}

export interface ThemePalette {
  canvasBg: string;
  patternColor: string;
  patternAccent: string;
  defaultInk: string;
  surfaceBg: string;
  surfaceBorder: string;
  textPrimary: string;
  textMuted: string;
  graphBg: string;
  graphAxis: string;
  graphGrid: string;
  selectionColor: string;
  guideColor: string;
  isLight: boolean;
}

export const THEME_PALETTES: Record<ThemeMode, ThemePalette> = {
  slate: {
    canvasBg: '#0f172a',
    patternColor: 'rgba(148, 163, 184, 0.16)',
    patternAccent: 'rgba(148, 163, 184, 0.30)',
    defaultInk: '#f8fafc',
    surfaceBg: '#1e293b',
    surfaceBorder: 'rgba(148, 163, 184, 0.22)',
    textPrimary: '#f1f5f9',
    textMuted: '#94a3b8',
    graphBg: '#111c33',
    graphAxis: '#cbd5e1',
    graphGrid: 'rgba(148, 163, 184, 0.16)',
    selectionColor: '#38bdf8',
    guideColor: '#22d3ee',
    isLight: false
  },
  chalkboard: {
    canvasBg: '#131d19',
    patternColor: 'rgba(226, 240, 232, 0.14)',
    patternAccent: 'rgba(226, 240, 232, 0.28)',
    defaultInk: '#f4f7f2',
    surfaceBg: '#1b2823',
    surfaceBorder: 'rgba(226, 240, 232, 0.18)',
    textPrimary: '#f1f5f3',
    textMuted: '#9db4a8',
    graphBg: '#101916',
    graphAxis: '#c9ded2',
    graphGrid: 'rgba(180, 212, 195, 0.15)',
    selectionColor: '#5eead4',
    guideColor: '#22d3ee',
    isLight: false
  },
  classroom: {
    canvasBg: '#f8fafc',
    patternColor: 'rgba(51, 65, 85, 0.16)',
    patternAccent: 'rgba(51, 65, 85, 0.30)',
    defaultInk: '#0f172a',
    surfaceBg: '#ffffff',
    surfaceBorder: 'rgba(15, 23, 42, 0.14)',
    textPrimary: '#0f172a',
    textMuted: '#475569',
    graphBg: '#ffffff',
    graphAxis: '#1e293b',
    graphGrid: 'rgba(100, 116, 139, 0.18)',
    selectionColor: '#2563eb',
    guideColor: '#0891b2',
    isLight: true
  },
  blueprint: {
    canvasBg: '#0b1e3d',
    patternColor: 'rgba(125, 211, 252, 0.18)',
    patternAccent: 'rgba(125, 211, 252, 0.36)',
    defaultInk: '#e0f2fe',
    surfaceBg: '#102952',
    surfaceBorder: 'rgba(125, 211, 252, 0.25)',
    textPrimary: '#f0f9ff',
    textMuted: '#93c5fd',
    graphBg: '#091933',
    graphAxis: '#bae6fd',
    graphGrid: 'rgba(125, 211, 252, 0.18)',
    selectionColor: '#38bdf8',
    guideColor: '#67e8f9',
    isLight: false
  },
  oled: {
    canvasBg: '#000000',
    patternColor: 'rgba(255, 255, 255, 0.18)',
    patternAccent: 'rgba(255, 255, 255, 0.34)',
    defaultInk: '#ffffff',
    surfaceBg: '#0a0a0a',
    surfaceBorder: 'rgba(255, 255, 255, 0.28)',
    textPrimary: '#ffffff',
    textMuted: '#b3b3b3',
    graphBg: '#050505',
    graphAxis: '#ffffff',
    graphGrid: 'rgba(255, 255, 255, 0.16)',
    selectionColor: '#facc15',
    guideColor: '#22d3ee',
    isLight: false
  }
};

export function isValidThemeMode(val: unknown): val is ThemeMode {
  return (
    val === 'slate' ||
    val === 'chalkboard' ||
    val === 'classroom' ||
    val === 'blueprint' ||
    val === 'oled'
  );
}

export function generateId(prefix = 'el'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const time = Date.now().toString(36);
  return `${prefix}_${time}_${rand}`;
}
