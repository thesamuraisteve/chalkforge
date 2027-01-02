import {
  THEME_PALETTES,
  isValidThemeMode,
  type BackgroundPattern,
  type BoardElement,
  type ChartElement,
  type CodeElement,
  type GraphElement,
  type LessonDocument,
  type Slide,
  type TableElement,
  type ThemeMode
} from '../types.ts';
import { getSelectionBounds } from './geometry.ts';
import {
  catmullRomSpline,
  computeStrokeWidths,
  pointsToSmoothSvgPath,
  strokeToVariableOutlineSvgPath
} from './strokes.ts';
import { compileExpression, sampleFunction } from '../math/parser.ts';
import { renderFormulaToSvg } from '../math/formula.ts';
import { adaptColorForTheme, resolveFormulaThemeStyle } from './colors.ts';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface SvgExportOptions {
  padding?: number;
  includeBackground?: boolean;
  maxElements?: number;
}

export function exportSlideToSvg(
  slide: Slide,
  theme: ThemeMode,
  options: SvgExportOptions = {}
): string {
  const padding = options.padding ?? 48;
  const includeBackground = options.includeBackground ?? true;
  const elements =
    options.maxElements !== undefined
      ? slide.elements.slice(0, Math.max(0, options.maxElements))
      : slide.elements;

  const palette = THEME_PALETTES[theme];
  const bounds = getSelectionBounds(elements) ?? { x: 0, y: 0, w: 960, h: 600 };
  const vx = bounds.x - padding;
  const vy = bounds.y - padding;
  const vw = Math.max(320, bounds.w + padding * 2);
  const vh = Math.max(240, bounds.h + padding * 2);

  const defs: string[] = [];
  const bgLayer = includeBackground
    ? buildBackgroundSvg(slide.background, vx, vy, vw, vh, palette.canvasBg, palette.patternColor, defs)
    : '';

  const elementSvgs = elements.map((el) => elementToSvg(el, theme, defs)).join('\n  ');

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx.toFixed(1)} ${vy.toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" width="${Math.round(vw)}" height="${Math.round(vh)}">`,
    defs.length > 0 ? `  <defs>\n    ${defs.join('\n    ')}\n  </defs>` : '',
    bgLayer ? `  ${bgLayer}` : '',
    `  <g id="chalkforge-elements">`,
    `    ${elementSvgs}`,
    `  </g>`,
    `</svg>`
  ]
    .filter(Boolean)
    .join('\n');
}

function buildBackgroundSvg(
  pattern: BackgroundPattern,
  x: number,
  y: number,
  w: number,
  h: number,
  bgColor: string,
  patColor: string,
  defs: string[]
): string {
  const baseRect = `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${esc(bgColor)}" />`;
  if (pattern === 'blank') return baseRect;

  if (pattern === 'dots') {
    defs.push(
      `<pattern id="cf-bg-pat" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="14" cy="14" r="1.35" fill="${esc(patColor)}" /></pattern>`
    );
  } else if (pattern === 'grid') {
    defs.push(
      `<pattern id="cf-bg-pat" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M 32 0 L 0 0 0 32" fill="none" stroke="${esc(patColor)}" stroke-width="1" /></pattern>`
    );
  } else if (pattern === 'ruled') {
    defs.push(
      `<pattern id="cf-bg-pat" width="36" height="36" patternUnits="userSpaceOnUse"><line x1="0" y1="35.5" x2="36" y2="35.5" stroke="${esc(patColor)}" stroke-width="1" /></pattern>`
    );
  } else if (pattern === 'isometric') {
    const step = 36;
    const hStep = step * Math.sqrt(3);
    defs.push(
      `<pattern id="cf-bg-pat" width="${step}" height="${hStep.toFixed(2)}" patternUnits="userSpaceOnUse"><path d="M 0 ${(hStep / 2).toFixed(2)} L ${(step / 2).toFixed(2)} 0 L ${step} ${(hStep / 2).toFixed(2)} L ${(step / 2).toFixed(2)} ${hStep.toFixed(2)} Z" fill="none" stroke="${esc(patColor)}" stroke-width="0.9" /></pattern>`
    );
  }

  return `${baseRect}\n  <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="url(#cf-bg-pat)" />`;
}

function elementToSvg(el: BoardElement, theme: ThemeMode, defs: string[]): string {
  const palette = THEME_PALETTES[theme];

  switch (el.type) {
    case 'stroke': {
      if (el.points.length === 0) return '';
      const smoothed = catmullRomSpline(el.points, 3);
      const col = adaptColorForTheme(el.color, theme, el.tool === 'highlighter' ? 'highlighter' : 'ink');
      if (el.tool === 'highlighter') {
        const d = pointsToSmoothSvgPath(smoothed);
        return `<path d="${d}" fill="none" stroke="${esc(col)}" stroke-width="${el.width.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity="${el.opacity.toFixed(2)}" />`;
      }
      const segs = computeStrokeWidths(smoothed, el.width, true);
      const outline = strokeToVariableOutlineSvgPath(segs);
      return `<path d="${outline}" fill="${esc(col)}" opacity="${el.opacity.toFixed(2)}" />`;
    }

    case 'shape': {
      const fill = el.fillColor === 'transparent' ? 'none' : esc(el.fillColor);
      const strokeCol = adaptColorForTheme(el.strokeColor, theme);
      let geom = '';
      if (el.shape === 'rect') {
        geom = `<rect x="${el.x.toFixed(1)}" y="${el.y.toFixed(1)}" width="${el.w.toFixed(1)}" height="${el.h.toFixed(1)}" rx="8" fill="${fill}" stroke="${esc(strokeCol)}" stroke-width="${el.strokeWidth}" />`;
      } else if (el.shape === 'ellipse') {
        geom = `<ellipse cx="${(el.x + el.w / 2).toFixed(1)}" cy="${(el.y + el.h / 2).toFixed(1)}" rx="${(el.w / 2).toFixed(1)}" ry="${(el.h / 2).toFixed(1)}" fill="${fill}" stroke="${esc(strokeCol)}" stroke-width="${el.strokeWidth}" />`;
      } else {
        const cx = el.x + el.w / 2;
        const cy = el.y + el.h / 2;
        const pts = `${cx.toFixed(1)},${el.y.toFixed(1)} ${(el.x + el.w).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(el.y + el.h).toFixed(1)} ${el.x.toFixed(1)},${cy.toFixed(1)}`;
        geom = `<polygon points="${pts}" fill="${fill}" stroke="${esc(strokeCol)}" stroke-width="${el.strokeWidth}" stroke-linejoin="round" />`;
      }

      const labelSvg = el.label.trim()
        ? `<text x="${(el.x + el.w / 2).toFixed(1)}" y="${(el.y + el.h / 2).toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-family="system-ui, -apple-system, sans-serif" font-size="${el.fontSize}" fill="${esc(strokeCol)}">${esc(el.label)}</text>`
        : '';

      return `<g>${geom}${labelSvg}</g>`;
    }

    case 'connector': {
      const strokeCol = adaptColorForTheme(el.strokeColor, theme);
      const dash = el.dashed ? ' stroke-dasharray="8 6"' : '';
      let arrowSvg = '';
      if (el.kind === 'arrow') {
        const angle = Math.atan2(el.y2 - el.y1, el.x2 - el.x1);
        const headLen = Math.max(11, el.strokeWidth * 4.2);
        const a1 = angle - Math.PI / 6.5;
        const a2 = angle + Math.PI / 6.5;
        const px1 = el.x2 - headLen * Math.cos(a1);
        const py1 = el.y2 - headLen * Math.sin(a1);
        const px2 = el.x2 - headLen * Math.cos(a2);
        const py2 = el.y2 - headLen * Math.sin(a2);
        arrowSvg = `<polygon points="${el.x2.toFixed(1)},${el.y2.toFixed(1)} ${px1.toFixed(1)},${py1.toFixed(1)} ${px2.toFixed(1)},${py2.toFixed(1)}" fill="${esc(strokeCol)}" />`;
      }
      return `<g><line x1="${el.x1.toFixed(1)}" y1="${el.y1.toFixed(1)}" x2="${el.x2.toFixed(1)}" y2="${el.y2.toFixed(1)}" stroke="${esc(strokeCol)}" stroke-width="${el.strokeWidth}" stroke-linecap="round"${dash} />${arrowSvg}</g>`;
    }

    case 'text': {
      const col = adaptColorForTheme(el.color, theme);
      const lines = el.text.split('\n');
      const lh = el.fontSize * 1.35;
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${(el.x + 6).toFixed(1)}" dy="${idx === 0 ? el.fontSize : lh}">${esc(line || ' ')}</tspan>`
        )
        .join('');
      return `<text y="${(el.y + 4).toFixed(1)}" font-family="system-ui, -apple-system, sans-serif" font-size="${el.fontSize}" fill="${esc(col)}">${tspans}</text>`;
    }

    case 'sticky': {
      const lines = el.text.split('\n');
      const lh = el.fontSize * 1.35;
      const tspans = lines
        .map(
          (line, idx) =>
            `<tspan x="${(el.x + 14).toFixed(1)}" dy="${idx === 0 ? el.fontSize + 14 : lh}">${esc(line || ' ')}</tspan>`
        )
        .join('');
      return `<g><rect x="${el.x.toFixed(1)}" y="${el.y.toFixed(1)}" width="${el.w.toFixed(1)}" height="${el.h.toFixed(1)}" rx="10" fill="${esc(el.color)}" stroke="rgba(0,0,0,0.12)" stroke-width="1" /><text y="${el.y.toFixed(1)}" font-family="system-ui, -apple-system, sans-serif" font-size="${el.fontSize}" fill="${esc(el.textColor)}">${tspans}</text></g>`;
    }

    case 'formula': {
      const style = resolveFormulaThemeStyle(el, theme);
      const card = `<rect x="${el.x.toFixed(1)}" y="${el.y.toFixed(1)}" width="${el.w.toFixed(1)}" height="${el.h.toFixed(1)}" rx="10" fill="${esc(style.bgColor)}" stroke="${esc(style.borderColor)}" stroke-width="1.4" />`;
      const formulaSvg = renderFormulaToSvg(
        el.source,
        el.x + el.w / 2,
        el.y + el.h / 2,
        el.fontSize,
        style.color
      );
      return `<g>${card}${formulaSvg}</g>`;
    }

    case 'graph':
      return graphToSvg(el, theme, palette, defs);

    case 'table':
      return tableToSvg(el, theme, palette);

    case 'chart':
      return chartToSvg(el, theme, palette);

    case 'code':
      return codeToSvg(el, theme, palette);
  }
}

function tableToSvg(
  el: TableElement,
  theme: ThemeMode,
  palette: (typeof THEME_PALETTES)[ThemeMode]
): string {
  const accent = adaptColorForTheme(el.accentColor, theme);
  const cols = Math.max(1, el.headers.length);
  const colW = el.w / cols;
  const titleH = 34;
  const headerH = 30;
  const rowCount = Math.max(1, el.rows.length);
  const rowH = Math.max(24, (el.h - titleH - headerH) / rowCount);
  const parts: string[] = [];

  parts.push(
    `<rect x="${el.x.toFixed(1)}" y="${el.y.toFixed(1)}" width="${el.w.toFixed(1)}" height="${el.h.toFixed(1)}" rx="10" fill="${esc(palette.graphBg)}" stroke="${esc(palette.surfaceBorder)}" stroke-width="1.4" />`
  );
  parts.push(
    `<text x="${(el.x + 12).toFixed(1)}" y="${(el.y + 22).toFixed(1)}" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${esc(palette.textPrimary)}">${esc(el.title)}</text>`
  );
  parts.push(
    `<rect x="${el.x.toFixed(1)}" y="${(el.y + titleH).toFixed(1)}" width="${el.w.toFixed(1)}" height="${headerH.toFixed(1)}" fill="${esc(accent)}" fill-opacity="0.18" />`
  );

  el.headers.forEach((h, c) => {
    parts.push(
      `<text x="${(el.x + c * colW + 10).toFixed(1)}" y="${(el.y + titleH + 20).toFixed(1)}" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="${esc(accent)}">${esc(h)}</text>`
    );
  });

  el.rows.forEach((row, r) => {
    const ry = el.y + titleH + headerH + r * rowH;
    parts.push(
      `<line x1="${el.x.toFixed(1)}" y1="${ry.toFixed(1)}" x2="${(el.x + el.w).toFixed(1)}" y2="${ry.toFixed(1)}" stroke="${esc(palette.surfaceBorder)}" stroke-width="1" />`
    );
    row.forEach((cell, c) => {
      parts.push(
        `<text x="${(el.x + c * colW + 10).toFixed(1)}" y="${(ry + rowH * 0.62).toFixed(1)}" font-family="system-ui, sans-serif" font-size="12" fill="${esc(palette.textPrimary)}">${esc(cell)}</text>`
      );
    });
  });

  return `<g>${parts.join('')}</g>`;
}

function chartToSvg(
  el: ChartElement,
  theme: ThemeMode,
  palette: (typeof THEME_PALETTES)[ThemeMode]
): string {
  const parts: string[] = [];
  parts.push(
    `<rect x="${el.x.toFixed(1)}" y="${el.y.toFixed(1)}" width="${el.w.toFixed(1)}" height="${el.h.toFixed(1)}" rx="10" fill="${esc(palette.graphBg)}" stroke="${esc(palette.surfaceBorder)}" stroke-width="1.4" />`
  );
  parts.push(
    `<text x="${(el.x + 14).toFixed(1)}" y="${(el.y + 22).toFixed(1)}" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${esc(palette.textPrimary)}">${esc(el.title)}</text>`
  );

  const padX = 22;
  const topY = el.y + 44;
  const baseY = el.y + el.h - 32;
  const plotW = Math.max(40, el.w - padX * 2);
  const plotH = Math.max(40, baseY - topY);
  const maxVal = Math.max(1, ...el.items.map((it) => Math.abs(it.value)));

  parts.push(
    `<line x1="${(el.x + padX).toFixed(1)}" y1="${baseY.toFixed(1)}" x2="${(el.x + padX + plotW).toFixed(1)}" y2="${baseY.toFixed(1)}" stroke="${esc(palette.graphAxis)}" stroke-width="1.2" />`
  );

  const count = Math.max(1, el.items.length);
  const slotW = plotW / count;
  const barW = Math.max(16, Math.min(54, slotW * 0.62));

  el.items.forEach((item, idx) => {
    const bh = Math.max(4, (Math.max(0, item.value) / maxVal) * (plotH - 18));
    const bx = el.x + padX + idx * slotW + (slotW - barW) / 2;
    const by = baseY - bh;
    const col = adaptColorForTheme(item.color, theme);
    parts.push(
      `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="4" fill="${esc(col)}" />`
    );
    parts.push(
      `<text x="${(bx + barW / 2).toFixed(1)}" y="${(by - 5).toFixed(1)}" text-anchor="middle" font-family="ui-monospace, monospace" font-size="10.5" fill="${esc(palette.textPrimary)}">${esc(String(item.value))}</text>`
    );
    parts.push(
      `<text x="${(bx + barW / 2).toFixed(1)}" y="${(baseY + 16).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" fill="${esc(palette.textMuted)}">${esc(item.label)}</text>`
    );
  });

  return `<g>${parts.join('')}</g>`;
}

function codeToSvg(
  el: CodeElement,
  _theme: ThemeMode,
  palette: (typeof THEME_PALETTES)[ThemeMode]
): string {
  const bg = palette.isLight ? '#0f172a' : palette.graphBg;
  const lines = el.code.split('\n');
  const lh = el.fontSize * 1.45;
  const tspans = lines
    .map(
      (line, idx) =>
        `<tspan x="${(el.x + 14).toFixed(1)}" y="${(el.y + 46 + idx * lh).toFixed(1)}">${esc(line || ' ')}</tspan>`
    )
    .join('');
  return `<g><rect x="${el.x.toFixed(1)}" y="${el.y.toFixed(1)}" width="${el.w.toFixed(1)}" height="${el.h.toFixed(1)}" rx="10" fill="${esc(bg)}" stroke="${esc(palette.surfaceBorder)}" stroke-width="1.4" /><text x="${(el.x + 14).toFixed(1)}" y="${(el.y + 21).toFixed(1)}" font-family="ui-monospace, monospace" font-size="11.5" font-weight="700" fill="#94a3b8">${esc(el.title)} (${esc(el.language)})</text><text font-family="ui-monospace, monospace" font-size="${el.fontSize}" fill="#e2e8f0">${tspans}</text></g>`;
}

function graphToSvg(
  el: GraphElement,
  theme: ThemeMode,
  palette: (typeof THEME_PALETTES)[ThemeMode],
  defs: string[]
): string {
  const clipId = `clip_${el.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const headerH = 30;
  const pad = 12;
  const gx = el.x + pad;
  const gy = el.y + headerH + 4;
  const gw = Math.max(40, el.w - pad * 2);
  const gh = Math.max(40, el.h - headerH - pad - 4);

  defs.push(
    `<clipPath id="${clipId}"><rect x="${gx.toFixed(1)}" y="${gy.toFixed(1)}" width="${gw.toFixed(1)}" height="${gh.toFixed(1)}" /></clipPath>`
  );

  const mapX = (wx: number) => gx + ((wx - el.xMin) / (el.xMax - el.xMin)) * gw;
  const mapY = (wy: number) => gy + gh - ((wy - el.yMin) / (el.yMax - el.yMin)) * gh;

  const parts: string[] = [];
  parts.push(
    `<rect x="${el.x.toFixed(1)}" y="${el.y.toFixed(1)}" width="${el.w.toFixed(1)}" height="${el.h.toFixed(1)}" rx="10" fill="${esc(palette.graphBg)}" stroke="${esc(palette.surfaceBorder)}" stroke-width="1.4" />`
  );
  parts.push(
    `<text x="${(el.x + 12).toFixed(1)}" y="${(el.y + 20).toFixed(1)}" font-family="system-ui, sans-serif" font-size="13" font-weight="600" fill="${esc(palette.textPrimary)}">${esc(el.title)}</text>`
  );

  const inner: string[] = [];
  if (el.showGrid) {
    const xStep = niceStep(el.xMax - el.xMin);
    const yStep = niceStep(el.yMax - el.yMin);
    for (let x = Math.ceil(el.xMin / xStep) * xStep; x <= el.xMax; x += xStep) {
      const sx = mapX(x);
      inner.push(
        `<line x1="${sx.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${sx.toFixed(1)}" y2="${(gy + gh).toFixed(1)}" stroke="${esc(palette.graphGrid)}" stroke-width="1" />`
      );
    }
    for (let y = Math.ceil(el.yMin / yStep) * yStep; y <= el.yMax; y += yStep) {
      const sy = mapY(y);
      inner.push(
        `<line x1="${gx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${(gx + gw).toFixed(1)}" y2="${sy.toFixed(1)}" stroke="${esc(palette.graphGrid)}" stroke-width="1" />`
      );
    }
  }

  // Axes
  if (el.xMin <= 0 && el.xMax >= 0) {
    const ax = mapX(0);
    inner.push(
      `<line x1="${ax.toFixed(1)}" y1="${gy.toFixed(1)}" x2="${ax.toFixed(1)}" y2="${(gy + gh).toFixed(1)}" stroke="${esc(palette.graphAxis)}" stroke-width="1.4" />`
    );
  }
  if (el.yMin <= 0 && el.yMax >= 0) {
    const ay = mapY(0);
    inner.push(
      `<line x1="${gx.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${(gx + gw).toFixed(1)}" y2="${ay.toFixed(1)}" stroke="${esc(palette.graphAxis)}" stroke-width="1.4" />`
    );
  }

  for (const fnItem of el.functions) {
    if (!fnItem.visible || !fnItem.expression.trim()) continue;
    const compiled = compileExpression(fnItem.expression);
    if (!compiled.ok) continue;
    const segs = sampleFunction(compiled.fn, el.xMin, el.xMax, 240, el.yMax - el.yMin);
    const curveCol = adaptColorForTheme(fnItem.color, theme);
    for (const seg of segs) {
      if (seg.length < 2) continue;
      const d = seg
        .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${mapX(pt.x).toFixed(1)} ${mapY(pt.y).toFixed(1)}`)
        .join(' ');
      inner.push(
        `<path d="${d}" fill="none" stroke="${esc(curveCol)}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />`
      );
    }
  }

  parts.push(`<g clip-path="url(#${clipId})">${inner.join('')}</g>`);
  return `<g>${parts.join('')}</g>`;
}

export function niceStep(span: number): number {
  const raw = Math.max(1e-6, span / 8);
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / pow;
  if (norm < 1.5) return pow;
  if (norm < 3.5) return 2 * pow;
  if (norm < 7.5) return 5 * pow;
  return 10 * pow;
}

export function serializeLesson(doc: LessonDocument): string {
  return JSON.stringify(doc, null, 2);
}

export function deserializeLesson(
  raw: string
): { ok: true; doc: LessonDocument } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<LessonDocument>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Lesson file is not a valid JSON object.' };
    }
    if (!Array.isArray(parsed.slides) || parsed.slides.length === 0) {
      return { ok: false, error: 'Lesson must contain at least one slide.' };
    }
    const theme: ThemeMode = isValidThemeMode(parsed.theme) ? parsed.theme : 'chalkboard';
    const slides: Slide[] = parsed.slides.map((s, idx) => ({
      id: typeof s.id === 'string' && s.id ? s.id : `slide_${idx + 1}`,
      title: typeof s.title === 'string' && s.title ? s.title : `Slide ${idx + 1}`,
      background: isValidBackground(s.background) ? s.background : 'dots',
      camera: {
        x: typeof s.camera?.x === 'number' && Number.isFinite(s.camera.x) ? s.camera.x : 0,
        y: typeof s.camera?.y === 'number' && Number.isFinite(s.camera.y) ? s.camera.y : 0,
        zoom:
          typeof s.camera?.zoom === 'number' && Number.isFinite(s.camera.zoom)
            ? Math.min(4, Math.max(0.1, s.camera.zoom))
            : 1
      },
      elements: Array.isArray(s.elements) ? (s.elements as BoardElement[]) : [],
      createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now()
    }));

    const activeSlideId = slides.some((s) => s.id === parsed.activeSlideId)
      ? parsed.activeSlideId!
      : slides[0]!.id;

    return {
      ok: true,
      doc: {
        version: 1,
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : 'Untitled Lesson',
        theme,
        activeSlideId,
        slides,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now()
      }
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid JSON syntax.'
    };
  }
}

function isValidBackground(val: unknown): val is BackgroundPattern {
  return val === 'dots' || val === 'grid' || val === 'ruled' || val === 'isometric' || val === 'blank';
}
