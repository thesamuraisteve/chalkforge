import {
  THEME_PALETTES,
  type AlignmentGuide,
  type BackgroundPattern,
  type BoardElement,
  type Bounds,
  type Camera,
  type ChartElement,
  type CodeElement,
  type ConnectorElement,
  type FontStyleMode,
  type FormulaElement,
  type GeometryOverlayState,
  type GraphElement,
  type LaserPoint,
  type ShapeElement,
  type StickyElement,
  type StrokeElement,
  type TableElement,
  type TextElement,
  type ThemeMode,
  type ThemePalette
} from '../types.ts';
import {
  getElementAnchors,
  getElementBounds,
  getResizeHandles,
  getSelectionBounds,
  type AnchorPoint
} from './geometry.ts';
import { catmullRomSpline, computeStrokeWidths, smoothStrokePoints } from './strokes.ts';
import { compileExpression, findIntersections, sampleFunction } from '../math/parser.ts';
import { renderFormulaToCanvas } from '../math/formula.ts';
import { niceStep } from './exporter.ts';
import { adaptColorForTheme, resolveFormulaThemeStyle } from './colors.ts';
import { getBoardFontFamily } from '../core/workspace.ts';

export interface RenderOptions {
  width: number;
  height: number;
  dpr: number;
  theme: ThemeMode;
  background: BackgroundPattern;
  camera: Camera;
  elements: BoardElement[];
  selectedIds: Set<string>;
  hoveredId?: string | null;
  draftElement: BoardElement | null;
  marqueeBounds: Bounds | null;
  alignmentGuides?: AlignmentGuide[];
  activeAnchor: AnchorPoint | null;
  showAllAnchors: boolean;
  laserTrail: LaserPoint[];
  now: number;
  geometry: GeometryOverlayState;
  editingElementId: string | null;
  exportMode?: boolean;
  gridSize?: number;
  accentColor?: string;
  fontStyle?: FontStyleMode;
  strokeSmoothing?: number;
}

export function renderBoard(ctx: CanvasRenderingContext2D, opts: RenderOptions): void {
  const { width, height, dpr, theme, background, camera } = opts;
  const basePalette = THEME_PALETTES[theme];
  const palette: ThemePalette = opts.accentColor
    ? { ...basePalette, selectionColor: opts.accentColor }
    : basePalette;
  const fontFamily = getBoardFontFamily(opts.fontStyle ?? 'sans');
  const smoothing = opts.strokeSmoothing ?? 60;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 1. Clear & paint background
  ctx.fillStyle = palette.canvasBg;
  ctx.fillRect(0, 0, width, height);

  drawInfiniteBackground(ctx, width, height, camera, background, palette, opts.gridSize ?? 32);

  // 2. World-space transform
  ctx.save();
  ctx.translate(camera.x, camera.y);
  ctx.scale(camera.zoom, camera.zoom);

  // 3. Render elements in order
  for (const el of opts.elements) {
    if (el.id === opts.editingElementId && (el.type === 'text' || el.type === 'sticky')) {
      if (el.type === 'sticky') {
        drawStickyCardFrame(ctx, el);
      }
      continue;
    }
    drawElement(ctx, el, palette, theme, camera.zoom, fontFamily, smoothing);
  }

  // 4. Draft element being drawn
  if (opts.draftElement) {
    drawElement(ctx, opts.draftElement, palette, theme, camera.zoom, fontFamily, smoothing);
  }

  // 5. Smart anchor hints when drawing connectors
  if (!opts.exportMode && (opts.showAllAnchors || opts.activeAnchor)) {
    drawAnchorHints(ctx, opts.elements, opts.activeAnchor, palette, camera.zoom);
  }

  // 5.5 Subtle hover outline for discoverability
  if (!opts.exportMode && opts.hoveredId && !opts.selectedIds.has(opts.hoveredId)) {
    const hovered = opts.elements.find((e) => e.id === opts.hoveredId);
    if (hovered) {
      const hb = getElementBounds(hovered);
      ctx.save();
      ctx.strokeStyle = hovered.locked ? '#f59e0b' : palette.selectionColor;
      ctx.globalAlpha = 0.48;
      ctx.lineWidth = 1.3 / camera.zoom;
      if (hovered.locked) ctx.setLineDash([4 / camera.zoom, 3 / camera.zoom]);
      ctx.strokeRect(
        hb.x - 2 / camera.zoom,
        hb.y - 2 / camera.zoom,
        hb.w + 4 / camera.zoom,
        hb.h + 4 / camera.zoom
      );
      ctx.restore();
    }
  }

  // 5.8 Live Smart Alignment Guides (cyan)
  if (!opts.exportMode && opts.alignmentGuides && opts.alignmentGuides.length > 0) {
    drawAlignmentGuides(ctx, opts.alignmentGuides, palette.guideColor, camera.zoom);
  }

  // 6. Selection outline & handles
  if (!opts.exportMode && opts.selectedIds.size > 0) {
    const selected = opts.elements.filter((e) => opts.selectedIds.has(e.id));
    drawSelectionOverlay(ctx, selected, palette, camera.zoom);
  }

  // 7. Marquee selection box
  if (!opts.exportMode && opts.marqueeBounds) {
    const m = opts.marqueeBounds;
    ctx.save();
    ctx.fillStyle = palette.isLight ? 'rgba(37, 99, 235, 0.11)' : 'rgba(56, 189, 248, 0.14)';
    ctx.strokeStyle = palette.selectionColor;
    ctx.lineWidth = 1.4 / camera.zoom;
    ctx.setLineDash([6 / camera.zoom, 4 / camera.zoom]);
    ctx.fillRect(m.x, m.y, m.w, m.h);
    ctx.strokeRect(m.x, m.y, m.w, m.h);
    ctx.restore();
  }

  // 8. Geometry Tools Overlay (Ruler & Protractor in world space)
  if (!opts.exportMode) {
    if (opts.geometry.ruler.visible) {
      drawRuler(ctx, opts.geometry.ruler, theme, camera.zoom);
    }
    if (opts.geometry.protractor.visible) {
      drawProtractor(ctx, opts.geometry.protractor, theme, camera.zoom);
    }
  }

  // 9. Presentation Laser Pointer Trail
  if (!opts.exportMode && opts.laserTrail.length > 0) {
    drawLaserTrail(ctx, opts.laserTrail, opts.now, camera.zoom);
  }

  ctx.restore();
  ctx.restore();
}

function drawInfiniteBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  camera: Camera,
  pattern: BackgroundPattern,
  palette: ThemePalette,
  gridSize = 32
): void {
  if (pattern === 'blank') return;

  const left = -camera.x / camera.zoom;
  const top = -camera.y / camera.zoom;
  const right = (width - camera.x) / camera.zoom;
  const bottom = (height - camera.y) / camera.zoom;

  ctx.save();

  if (pattern === 'dots') {
    let step = gridSize;
    while (step * camera.zoom < 14) step *= 2;
    const startX = Math.floor(left / step) * step;
    const startY = Math.floor(top / step) * step;
    const radius = Math.max(0.9, Math.min(2.2, 1.35 * Math.sqrt(camera.zoom)));
    ctx.fillStyle = palette.patternColor;

    for (let wx = startX; wx <= right; wx += step) {
      const sx = wx * camera.zoom + camera.x;
      for (let wy = startY; wy <= bottom; wy += step) {
        const sy = wy * camera.zoom + camera.y;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'grid') {
    let step = gridSize;
    while (step * camera.zoom < 14) step *= 2;
    const majorEvery = 5;
    const startX = Math.floor(left / step) * step;
    const startY = Math.floor(top / step) * step;

    ctx.lineWidth = 1;
    for (let wx = startX; wx <= right; wx += step) {
      const sx = Math.round(wx * camera.zoom + camera.x) + 0.5;
      const isMajor = Math.round(wx / step) % majorEvery === 0;
      ctx.strokeStyle = isMajor ? palette.patternAccent : palette.patternColor;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
      ctx.stroke();
    }
    for (let wy = startY; wy <= bottom; wy += step) {
      const sy = Math.round(wy * camera.zoom + camera.y) + 0.5;
      const isMajor = Math.round(wy / step) % majorEvery === 0;
      ctx.strokeStyle = isMajor ? palette.patternAccent : palette.patternColor;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
      ctx.stroke();
    }
  } else if (pattern === 'ruled') {
    let step = 36;
    while (step * camera.zoom < 16) step *= 2;
    const startY = Math.floor(top / step) * step;
    ctx.strokeStyle = palette.patternColor;
    ctx.lineWidth = 1;
    for (let wy = startY; wy <= bottom; wy += step) {
      const sy = Math.round(wy * camera.zoom + camera.y) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(width, sy);
      ctx.stroke();
    }
    // Subtle vertical classroom margin line at x = 0
    const marginX = Math.round(camera.x) + 0.5;
    if (marginX >= 0 && marginX <= width) {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(marginX, 0);
      ctx.lineTo(marginX, height);
      ctx.stroke();
    }
  } else if (pattern === 'isometric') {
    let step = 44;
    while (step * camera.zoom < 22) step *= 2;
    const slope = Math.tan(Math.PI / 6); // 30 deg
    ctx.strokeStyle = palette.patternColor;
    ctx.lineWidth = 1;

    // Vertical lines
    const vxStep = step * Math.cos(Math.PI / 6);
    const startX = Math.floor(left / vxStep) * vxStep;
    for (let wx = startX; wx <= right; wx += vxStep) {
      const sx = wx * camera.zoom + camera.x;
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, height);
      ctx.stroke();
    }

    // +30 deg and -30 deg diagonal families
    const spanX = right - left;
    const yStep = step;
    const minC1 = Math.floor((top - right * slope) / yStep) * yStep;
    const maxC1 = Math.ceil((bottom - left * slope) / yStep) * yStep;
    for (let c = minC1; c <= maxC1; c += yStep) {
      const y1 = left * slope + c;
      const y2 = (left + spanX) * slope + c;
      ctx.beginPath();
      ctx.moveTo(left * camera.zoom + camera.x, y1 * camera.zoom + camera.y);
      ctx.lineTo((left + spanX) * camera.zoom + camera.x, y2 * camera.zoom + camera.y);
      ctx.stroke();
    }

    const minC2 = Math.floor((top + left * slope) / yStep) * yStep;
    const maxC2 = Math.ceil((bottom + right * slope) / yStep) * yStep;
    for (let c = minC2; c <= maxC2; c += yStep) {
      const y1 = -left * slope + c;
      const y2 = -(left + spanX) * slope + c;
      ctx.beginPath();
      ctx.moveTo(left * camera.zoom + camera.x, y1 * camera.zoom + camera.y);
      ctx.lineTo((left + spanX) * camera.zoom + camera.x, y2 * camera.zoom + camera.y);
      ctx.stroke();
    }
  }

  ctx.restore();
}

export function drawElement(
  ctx: CanvasRenderingContext2D,
  el: BoardElement,
  palette: ThemePalette,
  theme: ThemeMode,
  zoom: number,
  fontFamily = 'system-ui, -apple-system, Segoe UI, sans-serif',
  smoothing = 60
): void {
  switch (el.type) {
    case 'stroke':
      drawStroke(ctx, el, theme, smoothing);
      return;
    case 'shape':
      drawShape(ctx, el, theme, fontFamily);
      return;
    case 'connector':
      drawConnector(ctx, el, theme);
      return;
    case 'text':
      drawText(ctx, el, theme, fontFamily);
      return;
    case 'sticky':
      drawSticky(ctx, el, fontFamily);
      return;
    case 'graph':
      drawGraphWidget(ctx, el, palette, theme, zoom);
      return;
    case 'formula':
      drawFormulaCard(ctx, el, theme);
      return;
    case 'table':
      drawTableCard(ctx, el, palette, theme, fontFamily);
      return;
    case 'chart':
      drawChartCard(ctx, el, palette, theme, fontFamily);
      return;
    case 'code':
      drawCodeCard(ctx, el, palette);
      return;
  }
}

function drawStroke(
  ctx: CanvasRenderingContext2D,
  el: StrokeElement,
  theme: ThemeMode,
  smoothing = 60
): void {
  if (el.points.length === 0) return;

  const inkColor = adaptColorForTheme(el.color, theme, el.tool === 'highlighter' ? 'highlighter' : 'ink');

  ctx.save();
  ctx.globalAlpha = el.opacity;

  const preSmoothed = smoothing > 5 ? smoothStrokePoints(el.points, smoothing) : el.points;
  const subdivs = smoothing >= 65 ? 4 : smoothing >= 25 ? 3 : 1;
  const smoothed = subdivs > 1 ? catmullRomSpline(preSmoothed, subdivs) : preSmoothed;

  if (el.tool === 'highlighter' || smoothed.length <= 2) {
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = el.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(smoothed[0]!.x, smoothed[0]!.y);
    for (let i = 1; i < smoothed.length - 1; i++) {
      const cur = smoothed[i]!;
      const next = smoothed[i + 1]!;
      ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + next.x) * 0.5, (cur.y + next.y) * 0.5);
    }
    if (smoothed.length === 1) {
      ctx.lineTo(smoothed[0]!.x + 0.1, smoothed[0]!.y + 0.1);
    } else {
      const last = smoothed[smoothed.length - 1]!;
      ctx.lineTo(last.x, last.y);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Variable-width velocity-sensitive pen ribbon polygon for silky 400% zoom crispness
  const segs = computeStrokeWidths(smoothed, el.width, true);
  if (segs.length < 2) {
    ctx.restore();
    return;
  }

  const leftSide: { x: number; y: number }[] = [];
  const rightSide: { x: number; y: number }[] = [];
  for (let i = 0; i < segs.length; i++) {
    const prev = segs[Math.max(0, i - 1)]!;
    const cur = segs[i]!;
    const next = segs[Math.min(segs.length - 1, i + 1)]!;
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
      dx = 1;
      dy = 0;
    } else {
      dx /= len;
      dy /= len;
    }
    const nx = -dy;
    const ny = dx;
    const hw = cur.width * 0.5;
    leftSide.push({ x: cur.x + nx * hw, y: cur.y + ny * hw });
    rightSide.push({ x: cur.x - nx * hw, y: cur.y - ny * hw });
  }

  ctx.fillStyle = inkColor;
  ctx.beginPath();
  ctx.moveTo(leftSide[0]!.x, leftSide[0]!.y);
  for (let i = 1; i < leftSide.length; i++) {
    ctx.lineTo(leftSide[i]!.x, leftSide[i]!.y);
  }
  for (let i = rightSide.length - 1; i >= 0; i--) {
    ctx.lineTo(rightSide[i]!.x, rightSide[i]!.y);
  }
  ctx.closePath();
  ctx.fill();

  // Round start & end ink caps
  const first = segs[0]!;
  const last = segs[segs.length - 1]!;
  ctx.beginPath();
  ctx.arc(first.x, first.y, first.width * 0.5, 0, Math.PI * 2);
  ctx.arc(last.x, last.y, last.width * 0.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  el: ShapeElement,
  theme: ThemeMode,
  fontFamily: string
): void {
  const x = el.w >= 0 ? el.x : el.x + el.w;
  const y = el.h >= 0 ? el.y : el.y + el.h;
  const w = Math.abs(el.w);
  const h = Math.abs(el.h);
  const strokeCol = adaptColorForTheme(el.strokeColor, theme);

  ctx.save();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = el.strokeWidth;
  ctx.fillStyle = el.fillColor === 'transparent' ? 'rgba(0,0,0,0)' : el.fillColor;
  ctx.lineJoin = 'round';

  ctx.beginPath();
  if (el.shape === 'rect') {
    const r = Math.min(10, w / 4, h / 4);
    ctx.roundRect(x, y, w, h, r);
  } else if (el.shape === 'ellipse') {
    ctx.ellipse(x + w / 2, y + h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
  } else {
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.moveTo(cx, y);
    ctx.lineTo(x + w, cy);
    ctx.lineTo(cx, y + h);
    ctx.lineTo(x, cy);
    ctx.closePath();
  }

  if (el.fillColor !== 'transparent') ctx.fill();
  ctx.stroke();

  if (el.label.trim()) {
    ctx.fillStyle = strokeCol;
    ctx.font = `500 ${el.fontSize}px ${fontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    wrapCenteredText(ctx, el.label, x + w / 2, y + h / 2, Math.max(40, w - 20), el.fontSize * 1.25);
  }

  ctx.restore();
}

function drawConnector(ctx: CanvasRenderingContext2D, el: ConnectorElement, theme: ThemeMode): void {
  const strokeCol = adaptColorForTheme(el.strokeColor, theme);
  ctx.save();
  ctx.strokeStyle = strokeCol;
  ctx.fillStyle = strokeCol;
  ctx.lineWidth = el.strokeWidth;
  ctx.lineCap = 'round';

  if (el.dashed) {
    ctx.setLineDash([8, 6]);
  }

  const angle = Math.atan2(el.y2 - el.y1, el.x2 - el.x1);
  const headLen = el.kind === 'arrow' ? Math.max(11, el.strokeWidth * 4.2) : 0;
  const lineEndX = el.kind === 'arrow' ? el.x2 - headLen * 0.72 * Math.cos(angle) : el.x2;
  const lineEndY = el.kind === 'arrow' ? el.y2 - headLen * 0.72 * Math.sin(angle) : el.y2;

  ctx.beginPath();
  ctx.moveTo(el.x1, el.y1);
  ctx.lineTo(lineEndX, lineEndY);
  ctx.stroke();

  if (el.kind === 'arrow') {
    ctx.setLineDash([]);
    const a1 = angle - Math.PI / 6.5;
    const a2 = angle + Math.PI / 6.5;
    ctx.beginPath();
    ctx.moveTo(el.x2, el.y2);
    ctx.lineTo(el.x2 - headLen * Math.cos(a1), el.y2 - headLen * Math.sin(a1));
    ctx.lineTo(el.x2 - headLen * Math.cos(a2), el.y2 - headLen * Math.sin(a2));
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawText(
  ctx: CanvasRenderingContext2D,
  el: TextElement,
  theme: ThemeMode,
  fontFamily: string
): void {
  ctx.save();
  ctx.fillStyle = adaptColorForTheme(el.color, theme);
  ctx.font = `600 ${el.fontSize}px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const lines = el.text.split('\n');
  const lh = el.fontSize * 1.32;
  let y = el.y + 4;
  for (const line of lines) {
    ctx.fillText(line, el.x + 6, y);
    y += lh;
  }
  ctx.restore();
}

function drawStickyCardFrame(ctx: CanvasRenderingContext2D, el: StickyElement): void {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.fillStyle = el.color;
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 10);
  ctx.fill();

  // Subtle folded corner accent
  ctx.shadowColor = 'transparent';
  const fold = 16;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.beginPath();
  ctx.moveTo(el.x + el.w - fold, el.y + el.h);
  ctx.lineTo(el.x + el.w, el.y + el.h - fold);
  ctx.lineTo(el.x + el.w - fold, el.y + el.h - fold);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.1)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 10);
  ctx.stroke();
  ctx.restore();
}

function drawSticky(ctx: CanvasRenderingContext2D, el: StickyElement, fontFamily: string): void {
  drawStickyCardFrame(ctx, el);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(el.x + 10, el.y + 10, Math.max(20, el.w - 20), Math.max(20, el.h - 20), 4);
  ctx.clip();

  ctx.fillStyle = el.textColor;
  ctx.font = `500 ${el.fontSize}px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const maxWidth = Math.max(40, el.w - 28);
  const lh = el.fontSize * 1.38;
  let y = el.y + 14;
  for (const para of el.text.split('\n')) {
    const words = para.split(' ');
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        ctx.fillText(line, el.x + 14, y);
        line = word;
        y += lh;
      } else {
        line = test;
      }
    }
    ctx.fillText(line, el.x + 14, y);
    y += lh;
  }
  ctx.restore();
}

function drawFormulaCard(
  ctx: CanvasRenderingContext2D,
  el: FormulaElement,
  theme: ThemeMode
): void {
  const style = resolveFormulaThemeStyle(el, theme);
  const isLight = THEME_PALETTES[theme].isLight;

  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(0, 0, 0, 0.24)';
  ctx.shadowBlur = isLight ? 10 : 12;
  ctx.shadowOffsetY = 3;

  ctx.fillStyle = style.bgColor;
  ctx.strokeStyle = style.borderColor;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 12);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  // Small "MATH" badge in corner
  ctx.fillStyle = style.badgeColor;
  ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillText('MATH', el.x + el.w - 10, el.y + 7);

  ctx.beginPath();
  ctx.roundRect(el.x + 6, el.y + 6, Math.max(10, el.w - 12), Math.max(10, el.h - 12), 8);
  ctx.clip();

  renderFormulaToCanvas(ctx, el.source, el.x + el.w / 2, el.y + el.h / 2 + 2, el.fontSize, style.color);
  ctx.restore();
}

export function getGraphPlotArea(el: GraphElement): Bounds {
  const headerH = 36;
  const pad = 12;
  return {
    x: el.x + pad,
    y: el.y + headerH,
    w: Math.max(40, el.w - pad * 2),
    h: Math.max(40, el.h - headerH - pad - 24)
  };
}

function drawGraphWidget(
  ctx: CanvasRenderingContext2D,
  el: GraphElement,
  palette: ThemePalette,
  theme: ThemeMode,
  zoom: number
): void {
  ctx.save();
  ctx.shadowColor = palette.isLight ? 'rgba(15, 23, 42, 0.1)' : 'rgba(0, 0, 0, 0.26)';
  ctx.shadowBlur = palette.isLight ? 14 : 16;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = palette.graphBg;
  ctx.strokeStyle = palette.surfaceBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 12);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  // Header bar
  ctx.fillStyle = palette.textPrimary;
  ctx.font = '600 12.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(el.title, el.x + 14, el.y + 18, el.w - 90);

  // Domain pill
  ctx.fillStyle = palette.textMuted;
  ctx.font = '500 10.5px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`[${el.xMin.toFixed(1)}, ${el.xMax.toFixed(1)}]`, el.x + el.w - 12, el.y + 18);

  const area = getGraphPlotArea(el);
  const mapX = (wx: number) => area.x + ((wx - el.xMin) / (el.xMax - el.xMin)) * area.w;
  const mapY = (wy: number) => area.y + area.h - ((wy - el.yMin) / (el.yMax - el.yMin)) * area.h;

  // Clip plot region
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(area.x, area.y, area.w, area.h, 6);
  ctx.clip();

  ctx.fillStyle = palette.canvasBg;
  ctx.fillRect(area.x, area.y, area.w, area.h);

  const xStep = niceStep(el.xMax - el.xMin);
  const yStep = niceStep(el.yMax - el.yMin);

  if (el.showGrid) {
    ctx.strokeStyle = palette.graphGrid;
    ctx.lineWidth = 1;
    for (let x = Math.ceil(el.xMin / xStep) * xStep; x <= el.xMax; x += xStep) {
      const sx = mapX(x);
      ctx.beginPath();
      ctx.moveTo(sx, area.y);
      ctx.lineTo(sx, area.y + area.h);
      ctx.stroke();
    }
    for (let y = Math.ceil(el.yMin / yStep) * yStep; y <= el.yMax; y += yStep) {
      const sy = mapY(y);
      ctx.beginPath();
      ctx.moveTo(area.x, sy);
      ctx.lineTo(area.x + area.w, sy);
      ctx.stroke();
    }
  }

  // Coordinate Axes & Tick Labels
  ctx.strokeStyle = palette.graphAxis;
  ctx.lineWidth = 1.4;
  const axisY = el.yMin <= 0 && el.yMax >= 0 ? mapY(0) : area.y + area.h - 14;
  const axisX = el.xMin <= 0 && el.xMax >= 0 ? mapX(0) : area.x + 24;

  if (el.xMin <= 0 && el.xMax >= 0) {
    ctx.beginPath();
    ctx.moveTo(axisX, area.y);
    ctx.lineTo(axisX, area.y + area.h);
    ctx.stroke();
  }
  if (el.yMin <= 0 && el.yMax >= 0) {
    ctx.beginPath();
    ctx.moveTo(area.x, axisY);
    ctx.lineTo(area.x + area.w, axisY);
    ctx.stroke();
  }

  ctx.fillStyle = palette.textMuted;
  ctx.font = '500 10px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let x = Math.ceil(el.xMin / xStep) * xStep; x <= el.xMax; x += xStep) {
    if (Math.abs(x) < xStep * 0.05) continue;
    const sx = mapX(x);
    if (sx < area.x + 12 || sx > area.x + area.w - 12) continue;
    const labelY = Math.min(area.y + area.h - 14, Math.max(area.y + 4, axisY + 4));
    ctx.fillText(formatTick(x), sx, labelY);
  }
  ctx.textAlign = 'right';
  for (let y = Math.ceil(el.yMin / yStep) * yStep; y <= el.yMax; y += yStep) {
    if (Math.abs(y) < yStep * 0.05) continue;
    const sy = mapY(y);
    const labelX = Math.max(area.x + 28, axisX - 5);
    if (sy - area.y < 10) {
      ctx.textBaseline = 'top';
      ctx.fillText(formatTick(y), labelX, area.y + 4);
    } else if (area.y + area.h - sy < 10) {
      ctx.textBaseline = 'bottom';
      ctx.fillText(formatTick(y), labelX, area.y + area.h - 4);
    } else {
      ctx.textBaseline = 'middle';
      ctx.fillText(formatTick(y), labelX, sy);
    }
  }

  // Compile & plot curves
  const compiledList: {
    color: string;
    label: string;
    fn: (x: number) => number;
  }[] = [];

  const samples = Math.min(480, Math.max(180, Math.round(area.w * Math.max(1, zoom))));
  for (const fnItem of el.functions) {
    if (!fnItem.visible || !fnItem.expression.trim()) continue;
    const compiled = compileExpression(fnItem.expression);
    if (!compiled.ok) continue;
    const curveColor = adaptColorForTheme(fnItem.color, theme);
    compiledList.push({
      color: curveColor,
      label: fnItem.label || fnItem.expression,
      fn: compiled.fn
    });

    const segments = sampleFunction(compiled.fn, el.xMin, el.xMax, samples, el.yMax - el.yMin);
    ctx.strokeStyle = curveColor;
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const seg of segments) {
      if (seg.length < 2) continue;
      ctx.beginPath();
      seg.forEach((pt, idx) => {
        const sx = mapX(pt.x);
        const sy = mapY(pt.y);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }
  }

  // Intersection markers between pairs of curves
  if (el.showIntersections && compiledList.length >= 2) {
    for (let i = 0; i < compiledList.length; i++) {
      for (let j = i + 1; j < compiledList.length; j++) {
        const pts = findIntersections(compiledList[i]!.fn, compiledList[j]!.fn, el.xMin, el.xMax, 140);
        for (const p of pts) {
          if (p.y < el.yMin || p.y > el.yMax) continue;
          const sx = mapX(p.x);
          const sy = mapY(p.y);
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(sx, sy, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
    }
  }

  // Live inspection crosshair & readout
  if (el.inspectX !== null && el.inspectX >= el.xMin && el.inspectX <= el.xMax) {
    const ix = mapX(el.inspectX);
    ctx.strokeStyle = palette.selectionColor;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(ix, area.y);
    ctx.lineTo(ix, area.y + area.h);
    ctx.stroke();
    ctx.setLineDash([]);

    let badgeY = area.y + 8;
    for (const item of compiledList) {
      const yVal = item.fn(el.inspectX);
      if (!Number.isFinite(yVal)) continue;
      if (yVal >= el.yMin && yVal <= el.yMax) {
        const iy = mapY(yVal);
        ctx.fillStyle = item.color;
        ctx.strokeStyle = palette.graphBg;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ix, iy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      const txt = `(${el.inspectX.toFixed(2)}, ${yVal.toFixed(2)})`;
      ctx.font = '600 10.5px ui-monospace, SFMono-Regular, monospace';
      const tw = ctx.measureText(txt).width + 12;
      const bx = ix + 8 + tw > area.x + area.w ? ix - tw - 8 : ix + 8;
      ctx.fillStyle = palette.isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(10, 15, 20, 0.86)';
      ctx.beginPath();
      ctx.roundRect(bx, badgeY, tw, 17, 4);
      ctx.fill();
      if (palette.isLight) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = item.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, bx + 6, badgeY + 8.5);
      badgeY += 20;
    }
  }

  ctx.restore(); // end plot clip

  // Border around plot
  ctx.strokeStyle = palette.surfaceBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(area.x, area.y, area.w, area.h, 6);
  ctx.stroke();

  // Bottom Legend Bar
  let lx = el.x + 14;
  const ly = el.y + el.h - 13;
  ctx.font = '500 11px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const fnItem of el.functions) {
    if (!fnItem.visible || !fnItem.expression.trim()) continue;
    const text = fnItem.expression;
    const itemW = ctx.measureText(text).width + 24;
    if (lx + itemW > el.x + el.w - 10) break;
    ctx.fillStyle = adaptColorForTheme(fnItem.color, theme);
    ctx.beginPath();
    ctx.arc(lx + 4, ly, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = palette.textPrimary;
    ctx.fillText(text, lx + 12, ly);
    lx += itemW;
  }

  ctx.restore();
}

function formatTick(val: number): string {
  const rounded = Math.abs(val) < 1e-9 ? 0 : val;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-6) return String(Math.round(rounded));
  return Number(rounded.toFixed(2)).toString();
}

function drawAnchorHints(
  ctx: CanvasRenderingContext2D,
  elements: BoardElement[],
  activeAnchor: AnchorPoint | null,
  palette: ThemePalette,
  zoom: number
): void {
  const r = 4.5 / zoom;
  ctx.save();
  for (const el of elements) {
    const anchors = getElementAnchors(el);
    for (const a of anchors) {
      const isHot =
        activeAnchor && activeAnchor.elementId === a.elementId && activeAnchor.side === a.side;
      ctx.beginPath();
      ctx.arc(a.x, a.y, isHot ? r * 1.65 : r, 0, Math.PI * 2);
      ctx.fillStyle = isHot ? palette.selectionColor : 'rgba(255, 255, 255, 0.7)';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.4 / zoom;
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTableCard(
  ctx: CanvasRenderingContext2D,
  el: TableElement,
  palette: ThemePalette,
  theme: ThemeMode,
  fontFamily: string
): void {
  const accent = adaptColorForTheme(el.accentColor, theme);
  ctx.save();
  ctx.shadowColor = palette.isLight ? 'rgba(15, 23, 42, 0.08)' : 'rgba(0, 0, 0, 0.26)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = palette.graphBg;
  ctx.strokeStyle = palette.surfaceBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 12);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 12);
  ctx.clip();

  // Header title bar
  const titleH = 36;
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 13px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(el.title, el.x + 14, el.y + titleH / 2, el.w - 72);

  ctx.fillStyle = accent;
  ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('TABLE', el.x + el.w - 12, el.y + titleH / 2);

  const cols = Math.max(1, el.headers.length);
  const colW = el.w / cols;
  const headerH = 32;
  const rowCount = Math.max(1, el.rows.length);
  const rowH = Math.max(24, (el.h - titleH - headerH) / rowCount);

  // Column header band
  ctx.fillStyle = palette.isLight ? 'rgba(37, 99, 235, 0.08)' : 'rgba(94, 234, 212, 0.12)';
  ctx.fillRect(el.x, el.y + titleH, el.w, headerH);

  ctx.strokeStyle = palette.surfaceBorder;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(el.x, el.y + titleH);
  ctx.lineTo(el.x + el.w, el.y + titleH);
  ctx.moveTo(el.x, el.y + titleH + headerH);
  ctx.lineTo(el.x + el.w, el.y + titleH + headerH);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = `700 12px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  el.headers.forEach((hdr, c) => {
    ctx.fillText(hdr, el.x + c * colW + 12, el.y + titleH + headerH / 2, colW - 20);
  });

  // Rows
  el.rows.forEach((row, r) => {
    const ry = el.y + titleH + headerH + r * rowH;
    if (r % 2 === 1) {
      ctx.fillStyle = palette.isLight ? 'rgba(15, 23, 42, 0.025)' : 'rgba(255, 255, 255, 0.03)';
      ctx.fillRect(el.x, ry, el.w, rowH);
    }
    ctx.strokeStyle = palette.surfaceBorder;
    ctx.beginPath();
    ctx.moveTo(el.x, ry);
    ctx.lineTo(el.x + el.w, ry);
    ctx.stroke();

    ctx.fillStyle = palette.textPrimary;
    ctx.font = `500 12px ${fontFamily}`;
    row.forEach((cell, c) => {
      ctx.fillText(cell, el.x + c * colW + 12, ry + rowH / 2, colW - 20);
    });
  });

  // Vertical column dividers
  ctx.strokeStyle = palette.surfaceBorder;
  for (let c = 1; c < cols; c++) {
    const vx = el.x + c * colW;
    ctx.beginPath();
    ctx.moveTo(vx, el.y + titleH);
    ctx.lineTo(vx, el.y + el.h);
    ctx.stroke();
  }

  ctx.restore();
}

function drawChartCard(
  ctx: CanvasRenderingContext2D,
  el: ChartElement,
  palette: ThemePalette,
  theme: ThemeMode,
  fontFamily: string
): void {
  ctx.save();
  ctx.shadowColor = palette.isLight ? 'rgba(15, 23, 42, 0.09)' : 'rgba(0, 0, 0, 0.26)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;

  ctx.fillStyle = palette.graphBg;
  ctx.strokeStyle = palette.surfaceBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 12);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  // Title
  ctx.fillStyle = palette.textPrimary;
  ctx.font = `700 13px ${fontFamily}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(el.title, el.x + 14, el.y + 20, el.w - 76);

  ctx.fillStyle = palette.textMuted;
  ctx.font = '700 9.5px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('CHART', el.x + el.w - 12, el.y + 20);

  const padX = 24;
  const topY = el.y + 44;
  const baseY = el.y + el.h - 34;
  const plotW = Math.max(40, el.w - padX * 2);
  const plotH = Math.max(40, baseY - topY);
  const maxVal = Math.max(1, ...el.items.map((it) => Math.abs(it.value)));

  // Subtle horizontal guide lines
  ctx.strokeStyle = palette.graphGrid;
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const gy = baseY - (plotH * i) / 3;
    ctx.beginPath();
    ctx.moveTo(el.x + padX, gy);
    ctx.lineTo(el.x + padX + plotW, gy);
    ctx.stroke();
  }

  // Baseline axis
  ctx.strokeStyle = palette.graphAxis;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(el.x + padX, baseY);
  ctx.lineTo(el.x + padX + plotW, baseY);
  ctx.stroke();

  const count = Math.max(1, el.items.length);
  const slotW = plotW / count;
  const barW = Math.max(14, Math.min(54, slotW * 0.62));

  el.items.forEach((item, idx) => {
    const ratio = Math.max(0, item.value) / maxVal;
    const bh = Math.max(4, ratio * (plotH - 18));
    const bx = el.x + padX + idx * slotW + (slotW - barW) / 2;
    const by = baseY - bh;
    const col = adaptColorForTheme(item.color, theme);

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(bx, by, barW, bh, [5, 5, 1, 1]);
    ctx.fill();

    // Value label
    ctx.fillStyle = palette.textPrimary;
    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(String(Number(item.value.toFixed(1))), bx + barW / 2, by - 4);

    // X label
    ctx.fillStyle = palette.textMuted;
    ctx.font = `500 11px ${fontFamily}`;
    ctx.textBaseline = 'top';
    ctx.fillText(item.label, bx + barW / 2, baseY + 8, slotW - 4);
  });

  ctx.restore();
}

const CODE_KEYWORDS = new Set([
  'def', 'return', 'if', 'else', 'elif', 'while', 'for', 'in', 'class', 'import', 'from',
  'function', 'const', 'let', 'var', 'type', 'interface', 'number', 'string', 'boolean',
  'void', 'async', 'await', 'true', 'false', 'null', 'undefined', 'None', 'True', 'False',
  'and', 'or', 'not', 'int', 'float', 'struct', 'public', 'private'
]);

function drawCodeCard(
  ctx: CanvasRenderingContext2D,
  el: CodeElement,
  palette: ThemePalette
): void {
  ctx.save();
  ctx.shadowColor = palette.isLight ? 'rgba(15, 23, 42, 0.16)' : 'rgba(0, 0, 0, 0.32)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;

  const cardBg = palette.isLight ? '#0f172a' : '#0b1220';
  const headerBg = palette.isLight ? '#1e293b' : '#131d31';
  ctx.fillStyle = cardBg;
  ctx.strokeStyle = palette.isLight ? 'rgba(15, 23, 42, 0.35)' : palette.surfaceBorder;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 12);
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(el.x, el.y, el.w, el.h, 12);
  ctx.clip();

  // Window top bar
  const headerH = 30;
  ctx.fillStyle = headerBg;
  ctx.fillRect(el.x, el.y, el.w, headerH);

  // macOS-style dots
  const dotColors = ['#f87171', '#fbbf24', '#34d399'];
  dotColors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(el.x + 14 + i * 13, el.y + 15, 4, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 11.5px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(el.title, el.x + 56, el.y + 15, el.w - 130);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(el.language.toUpperCase(), el.x + el.w - 12, el.y + 15);

  // Syntax-highlighted code lines
  const lines = el.code.split('\n');
  const lh = el.fontSize * 1.48;
  ctx.font = `500 ${el.fontSize}px ui-monospace, "Cascadia Code", SFMono-Regular, Menlo, monospace`;
  ctx.textBaseline = 'top';

  lines.forEach((line, idx) => {
    const ly = el.y + headerH + 10 + idx * lh;
    if (ly > el.y + el.h - 6) return;

    // Line number
    ctx.fillStyle = '#475569';
    ctx.textAlign = 'right';
    ctx.fillText(String(idx + 1), el.x + 30, ly);

    // Tokenize & colorize code line
    ctx.textAlign = 'left';
    let curX = el.x + 40;
    const trimmed = line.trimStart();
    if (trimmed.startsWith('//') || trimmed.startsWith('#')) {
      ctx.fillStyle = '#64748b';
      ctx.fillText(line, curX, ly);
      return;
    }

    const tokens = line.match(/"[^"]*"|'[^']*'|\b[A-Za-z_]\w*\b|\b\d+(?:\.\d+)?\b|\s+|[^\s]/g) ?? [line];
    for (const tok of tokens) {
      if ((tok.startsWith('"') && tok.endsWith('"')) || (tok.startsWith("'") && tok.endsWith("'"))) {
        ctx.fillStyle = '#a3e635';
      } else if (CODE_KEYWORDS.has(tok)) {
        ctx.fillStyle = '#c084fc';
      } else if (/^\d/.test(tok)) {
        ctx.fillStyle = '#fbbf24';
      } else if (/^[()[\]{}:,;.=+\-*/<>!]+$/.test(tok)) {
        ctx.fillStyle = '#38bdf8';
      } else {
        ctx.fillStyle = '#e2e8f0';
      }
      ctx.fillText(tok, curX, ly);
      curX += ctx.measureText(tok).width;
    }
  });

  ctx.restore();
}

function drawAlignmentGuides(
  ctx: CanvasRenderingContext2D,
  guides: AlignmentGuide[],
  color: string,
  zoom: number
): void {
  const inv = 1 / zoom;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.4 * inv;
  ctx.setLineDash([5 * inv, 3 * inv]);

  for (const g of guides) {
    ctx.beginPath();
    if (g.orientation === 'vertical') {
      ctx.moveTo(g.pos, g.from);
      ctx.lineTo(g.pos, g.to);
    } else {
      ctx.moveTo(g.from, g.pos);
      ctx.lineTo(g.to, g.pos);
    }
    ctx.stroke();

    // Small crisp end-cap crosses
    ctx.setLineDash([]);
    const tick = 3.5 * inv;
    ctx.beginPath();
    if (g.orientation === 'vertical') {
      ctx.moveTo(g.pos - tick, g.from);
      ctx.lineTo(g.pos + tick, g.from);
      ctx.moveTo(g.pos - tick, g.to);
      ctx.lineTo(g.pos + tick, g.to);
    } else {
      ctx.moveTo(g.from, g.pos - tick);
      ctx.lineTo(g.from, g.pos + tick);
      ctx.moveTo(g.to, g.pos - tick);
      ctx.lineTo(g.to, g.pos + tick);
    }
    ctx.stroke();
    ctx.setLineDash([5 * inv, 3 * inv]);
  }
  ctx.restore();
}

function drawSelectionOverlay(
  ctx: CanvasRenderingContext2D,
  selected: BoardElement[],
  palette: ThemePalette,
  zoom: number
): void {
  const inv = 1 / zoom;
  ctx.save();
  ctx.strokeStyle = palette.selectionColor;
  ctx.lineWidth = 1.5 * inv;

  if (selected.length === 1) {
    const el = selected[0]!;
    const isLocked = Boolean(el.locked);
    const frameCol = isLocked ? '#f59e0b' : palette.selectionColor;
    ctx.strokeStyle = frameCol;

    if (el.type !== 'connector') {
      const b = getElementBounds(el);
      ctx.setLineDash([5 * inv, 4 * inv]);
      ctx.strokeRect(b.x - 3 * inv, b.y - 3 * inv, b.w + 6 * inv, b.h + 6 * inv);
      ctx.setLineDash([]);

      if (isLocked) {
        drawLockBadge(ctx, b.x + b.w - 4 * inv, b.y - 12 * inv, inv);
      }
    }
    if (!isLocked) {
      const handles = getResizeHandles(el);
      const sz = 8 * inv;
      for (const h of handles) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = palette.selectionColor;
        ctx.lineWidth = 1.8 * inv;
        if (el.type === 'connector') {
          ctx.beginPath();
          ctx.arc(h.x, h.y, 5.5 * inv, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(h.x - sz / 2, h.y - sz / 2, sz, sz);
          ctx.strokeRect(h.x - sz / 2, h.y - sz / 2, sz, sz);
        }
      }
    }
  } else {
    // Subtle individual item outlines inside multi-select
    for (const el of selected) {
      const eb = getElementBounds(el);
      ctx.save();
      ctx.strokeStyle = el.locked ? '#f59e0b' : palette.selectionColor;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.1 * inv;
      ctx.strokeRect(eb.x - 2 * inv, eb.y - 2 * inv, eb.w + 4 * inv, eb.h + 4 * inv);
      ctx.restore();
      if (el.locked) {
        drawLockBadge(ctx, eb.x + eb.w - 4 * inv, eb.y - 10 * inv, inv);
      }
    }

    const b = getSelectionBounds(selected);
    if (b) {
      ctx.strokeStyle = palette.selectionColor;
      ctx.lineWidth = 1.6 * inv;
      ctx.setLineDash([6 * inv, 4 * inv]);
      ctx.strokeRect(b.x - 6 * inv, b.y - 6 * inv, b.w + 12 * inv, b.h + 12 * inv);
      ctx.setLineDash([]);

      // Selection count pill
      const pillText = `${selected.length} selected`;
      ctx.font = `700 ${10.5 * inv}px ui-monospace, SFMono-Regular, monospace`;
      const tw = ctx.measureText(pillText).width + 12 * inv;
      const th = 18 * inv;
      ctx.fillStyle = palette.selectionColor;
      ctx.beginPath();
      ctx.roundRect(b.x - 6 * inv, b.y - 6 * inv - th - 4 * inv, tw, th, 4 * inv);
      ctx.fill();
      ctx.fillStyle = '#071318';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, b.x, b.y - 6 * inv - th / 2 - 4 * inv);
    }
  }

  ctx.restore();
}

function drawLockBadge(ctx: CanvasRenderingContext2D, rightX: number, topY: number, inv: number): void {
  const w = 52 * inv;
  const h = 16 * inv;
  ctx.save();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(rightX - w, topY - h / 2, w, h, 4 * inv);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 ${9.5 * inv}px ui-monospace, SFMono-Regular, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LOCKED', rightX - w / 2, topY + 0.5 * inv);
  ctx.restore();
}

function drawLaserTrail(
  ctx: CanvasRenderingContext2D,
  trail: LaserPoint[],
  now: number,
  zoom: number
): void {
  const lifetime = 760;
  const active = trail.filter((p) => now - p.t < lifetime);
  if (active.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Smooth quadratic trail segments with dual-layer neon bloom
  for (let i = 1; i < active.length; i++) {
    const p0 = active[Math.max(0, i - 2)]!;
    const prev = active[i - 1]!;
    const cur = active[i]!;
    const mid1X = (p0.x + prev.x) * 0.5;
    const mid1Y = (p0.y + prev.y) * 0.5;
    const mid2X = (prev.x + cur.x) * 0.5;
    const mid2Y = (prev.y + cur.y) * 0.5;

    const age = (now - cur.t) / lifetime;
    const alpha = Math.pow(Math.max(0, 1 - age), 1.35);

    // Outer ambient bloom
    ctx.strokeStyle = `rgba(244, 63, 94, ${(alpha * 0.28).toFixed(3)})`;
    ctx.lineWidth = (18 * alpha + 3) / zoom;
    ctx.beginPath();
    ctx.moveTo(mid1X, mid1Y);
    ctx.quadraticCurveTo(prev.x, prev.y, mid2X, mid2Y);
    ctx.stroke();

    // Mid ruby beam
    ctx.strokeStyle = `rgba(251, 113, 133, ${(alpha * 0.68).toFixed(3)})`;
    ctx.lineWidth = (8.5 * alpha + 1.5) / zoom;
    ctx.beginPath();
    ctx.moveTo(mid1X, mid1Y);
    ctx.quadraticCurveTo(prev.x, prev.y, mid2X, mid2Y);
    ctx.stroke();

    // Hot white-pink core
    ctx.strokeStyle = `rgba(255, 241, 242, ${(alpha * 0.98).toFixed(3)})`;
    ctx.lineWidth = (3.4 * alpha + 0.7) / zoom;
    ctx.beginPath();
    ctx.moveTo(mid1X, mid1Y);
    ctx.quadraticCurveTo(prev.x, prev.y, mid2X, mid2Y);
    ctx.stroke();
  }

  const head = active[active.length - 1]!;
  const headAlpha = Math.max(0, 1 - (now - head.t) / lifetime);
  if (headAlpha > 0.05) {
    const grad = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, 18 / zoom);
    grad.addColorStop(0, `rgba(255, 255, 255, ${headAlpha.toFixed(3)})`);
    grad.addColorStop(0.32, `rgba(244, 63, 94, ${(headAlpha * 0.85).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(head.x, head.y, 18 / zoom, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawRuler(
  ctx: CanvasRenderingContext2D,
  ruler: GeometryOverlayState['ruler'],
  theme: ThemeMode,
  zoom: number
): void {
  const isLight = THEME_PALETTES[theme].isLight;
  const height = 56;
  ctx.save();
  ctx.translate(ruler.x, ruler.y);
  ctx.rotate(ruler.angle);

  ctx.fillStyle = isLight ? 'rgba(251, 191, 36, 0.32)' : 'rgba(251, 191, 36, 0.22)';
  ctx.strokeStyle = isLight ? 'rgba(180, 83, 9, 0.85)' : 'rgba(253, 224, 71, 0.85)';
  ctx.lineWidth = 1.6 / Math.max(0.5, zoom);

  ctx.beginPath();
  ctx.roundRect(0, 0, ruler.length, height, 6);
  ctx.fill();
  ctx.stroke();

  // Ticks along top edge (1 unit = 20 world px)
  const tickColor = isLight ? '#78350f' : '#fef08a';
  ctx.strokeStyle = tickColor;
  ctx.fillStyle = tickColor;
  ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';

  const unitPx = 40;
  const subStep = unitPx / 4;
  for (let px = 0; px <= ruler.length; px += subStep) {
    const isMajor = Math.round(px % unitPx) === 0;
    const isHalf = Math.round(px % (unitPx / 2)) === 0;
    const tickH = isMajor ? 18 : isHalf ? 12 : 7;
    ctx.lineWidth = isMajor ? 1.4 : 1;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, tickH);
    ctx.stroke();
    if (isMajor && px > 0 && px < ruler.length - 10) {
      ctx.fillText(String(Math.round(px / unitPx)), px, 21);
    }
  }

  // Angle badge + rotation handle at right end
  const deg = (((ruler.angle * 180) / Math.PI) % 360 + 360) % 360;
  const normDeg = deg > 180 ? deg - 360 : deg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`${normDeg.toFixed(1)}°`, 12, height - 12);

  // Rotate knob
  ctx.fillStyle = '#f59e0b';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(ruler.length - 16, height / 2, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawProtractor(
  ctx: CanvasRenderingContext2D,
  prot: GeometryOverlayState['protractor'],
  theme: ThemeMode,
  zoom: number
): void {
  const isLight = THEME_PALETTES[theme].isLight;
  const r = prot.radius;
  ctx.save();
  ctx.translate(prot.x, prot.y);
  ctx.rotate(prot.angle);

  ctx.fillStyle = isLight ? 'rgba(14, 165, 233, 0.2)' : 'rgba(56, 189, 248, 0.16)';
  ctx.strokeStyle = isLight ? 'rgba(3, 105, 161, 0.85)' : 'rgba(125, 211, 252, 0.85)';
  ctx.lineWidth = 1.6 / Math.max(0.5, zoom);

  // Semicircle
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0, false);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner cutout arc
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.42, Math.PI, 0, false);
  ctx.stroke();

  // Degree ticks (0 to 180)
  const labelColor = isLight ? '#0c4a6e' : '#bae6fd';
  ctx.strokeStyle = labelColor;
  ctx.fillStyle = labelColor;
  ctx.font = '600 9.5px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let deg = 0; deg <= 180; deg += 5) {
    const rad = (-deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 10 === 0;
    const inner = r - (isMajor ? 16 : isMid ? 11 : 6);
    ctx.lineWidth = isMajor ? 1.4 : 0.9;
    ctx.beginPath();
    ctx.moveTo(Math.cos(rad) * inner, Math.sin(rad) * inner);
    ctx.lineTo(Math.cos(rad) * r, Math.sin(rad) * r);
    ctx.stroke();

    if (isMajor) {
      const lr = r - 27;
      ctx.fillText(`${deg}°`, Math.cos(rad) * lr, Math.sin(rad) * lr);
    }
  }

  // Center crosshair
  ctx.beginPath();
  ctx.moveTo(-10, 0);
  ctx.lineTo(10, 0);
  ctx.moveTo(0, -10);
  ctx.lineTo(0, 4);
  ctx.stroke();

  // Rotation knob at top
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -r, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function wrapCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  lineHeight: number
): void {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const startY = cy - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, cx, startY + idx * lineHeight);
  });
}
