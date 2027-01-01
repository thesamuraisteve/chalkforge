export type ThemeMode = 'chalkboard' | 'classroom';

export type BackgroundPattern = 'dots' | 'grid' | 'ruled' | 'isometric' | 'blank';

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

export interface BaseElement {
  id: string;
  type: string;
  createdAt: number;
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

export type BoardElement =
  | StrokeElement
  | ShapeElement
  | ConnectorElement
  | TextElement
  | StickyElement
  | GraphElement
  | FormulaElement;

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
}

export const THEME_PALETTES: Record<ThemeMode, ThemePalette> = {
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
    selectionColor: '#5eead4'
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
    selectionColor: '#2563eb'
  }
};

export function generateId(prefix = 'el'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const time = Date.now().toString(36);
  return `${prefix}_${time}_${rand}`;
}
