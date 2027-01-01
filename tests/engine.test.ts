import { describe, expect, it } from 'vitest';
import {
  catmullRomSpline,
  computeStrokeWidths,
  filterPoints,
  pointsToSmoothSvgPath,
  strokeToVariableOutlineSvgPath
} from '../src/engine/strokes.ts';
import {
  computeFitCamera,
  findNearestAnchor,
  getElementBounds,
  hitTestElement,
  hitTestResizeHandle,
  resizeElementWithHandle,
  screenToWorld,
  snapPointToRuler,
  syncAttachedConnectors,
  translateElement,
  worldToScreen,
  zoomAtPoint
} from '../src/engine/geometry.ts';
import { adaptColorForTheme, resolveFormulaThemeStyle } from '../src/engine/colors.ts';
import { HistoryStack } from '../src/engine/history.ts';
import {
  deserializeLesson,
  exportSlideToSvg,
  serializeLesson
} from '../src/engine/exporter.ts';
import { createSampleLesson } from '../src/data/sampleLesson.ts';
import type { BoardElement, ConnectorElement, ShapeElement, StrokeElement } from '../src/types.ts';

describe('Stroke Smoothing & Variable-Width Ink Engine', () => {
  it('filters closely clustered points while preserving start and end', () => {
    const raw = [
      { x: 0, y: 0, t: 0 },
      { x: 0.3, y: 0.2, t: 10 },
      { x: 0.6, y: 0.4, t: 20 },
      { x: 10, y: 0, t: 30 },
      { x: 10.2, y: 0.1, t: 40 },
      { x: 25, y: 5, t: 50 }
    ];
    const filtered = filterPoints(raw, 2);
    expect(filtered.length).toBe(3);
    expect(filtered[0]).toEqual(raw[0]);
    expect(filtered[filtered.length - 1]).toEqual(raw[raw.length - 1]);
  });

  it('interpolates Catmull-Rom spline points smoothly and computes velocity-sensitive widths', () => {
    const slowPts = [
      { x: 0, y: 0, t: 0 },
      { x: 10, y: 4, t: 100 },
      { x: 20, y: 2, t: 200 },
      { x: 30, y: 8, t: 300 }
    ];
    const fastPts = [
      { x: 0, y: 0, t: 0 },
      { x: 80, y: 4, t: 15 },
      { x: 160, y: 2, t: 30 },
      { x: 240, y: 8, t: 45 }
    ];

    const smoothed = catmullRomSpline(slowPts, 4);
    expect(smoothed.length).toBeGreaterThan(slowPts.length);

    const slowSegs = computeStrokeWidths(slowPts, 4, true);
    const fastSegs = computeStrokeWidths(fastPts, 4, true);
    expect(slowSegs[2]!.width).toBeGreaterThan(fastSegs[2]!.width);
  });

  it('generates valid SVG path strings for quadratic curves and variable-width outlines', () => {
    const pts = [
      { x: 0, y: 0, t: 0 },
      { x: 20, y: 15, t: 20 },
      { x: 45, y: 5, t: 40 }
    ];
    const quadPath = pointsToSmoothSvgPath(pts);
    expect(quadPath.startsWith('M 0.00 0.00')).toBe(true);
    expect(quadPath).toContain('Q ');

    const outline = strokeToVariableOutlineSvgPath(computeStrokeWidths(pts, 4, true));
    expect(outline.startsWith('M ')).toBe(true);
    expect(outline.endsWith('Z')).toBe(true);
  });
});

describe('Infinite Camera, Geometry, Hit-Testing & Anchor Snapping', () => {
  it('keeps the world point under cursor invariant during cursor-centered zoom', () => {
    const cam = { x: 120, y: -40, zoom: 1.0 };
    const cursor = { x: 420, y: 280 };
    const worldBefore = screenToWorld(cursor.x, cursor.y, cam);
    const zoomed = zoomAtPoint(cam, cursor.x, cursor.y, 2.4);
    const worldAfter = screenToWorld(cursor.x, cursor.y, zoomed);

    expect(zoomed.zoom).toBeCloseTo(2.4, 6);
    expect(worldAfter.x).toBeCloseTo(worldBefore.x, 6);
    expect(worldAfter.y).toBeCloseTo(worldBefore.y, 6);
  });

  it('clamps zoom strictly to the 10%-400% range', () => {
    const cam = { x: 0, y: 0, zoom: 1 };
    expect(zoomAtPoint(cam, 100, 100, 0.01).zoom).toBe(0.1);
    expect(zoomAtPoint(cam, 100, 100, 12).zoom).toBe(4.0);
  });

  it('accurately hit-tests rectangles, diamonds, ellipses, strokes, and connectors', () => {
    const diamond: ShapeElement = {
      id: 'd1',
      type: 'shape',
      shape: 'diamond',
      x: 0,
      y: 0,
      w: 100,
      h: 100,
      strokeColor: '#fff',
      fillColor: 'transparent',
      strokeWidth: 2,
      label: '',
      fontSize: 14,
      createdAt: 1
    };
    expect(hitTestElement(diamond, { x: 50, y: 50 }, 4)).toBe(true);
    expect(hitTestElement(diamond, { x: 2, y: 2 }, 2)).toBe(false); // outside diamond corner

    const stroke: StrokeElement = {
      id: 's1',
      type: 'stroke',
      tool: 'pen',
      points: [
        { x: 0, y: 0, t: 0 },
        { x: 100, y: 0, t: 10 }
      ],
      color: '#fff',
      width: 4,
      opacity: 1,
      createdAt: 1
    };
    expect(hitTestElement(stroke, { x: 50, y: 3 }, 8)).toBe(true);
    expect(hitTestElement(stroke, { x: 50, y: 40 }, 8)).toBe(false);
    expect(getElementBounds(stroke).w).toBeGreaterThanOrEqual(100);
  });

  it('snaps connectors to shape anchors and keeps them attached when shapes move', () => {
    const boxA: ShapeElement = {
      id: 'boxA',
      type: 'shape',
      shape: 'rect',
      x: 0,
      y: 0,
      w: 100,
      h: 60,
      strokeColor: '#fff',
      fillColor: 'transparent',
      strokeWidth: 2,
      label: 'A',
      fontSize: 14,
      createdAt: 1
    };
    const boxB: ShapeElement = {
      ...boxA,
      id: 'boxB',
      x: 200,
      y: 0,
      label: 'B'
    };
    const snap = findNearestAnchor([boxA, boxB], { x: 104, y: 31 }, 20);
    expect(snap).not.toBeNull();
    expect(snap?.elementId).toBe('boxA');
    expect(snap?.side).toBe('right');

    const conn: ConnectorElement = {
      id: 'c1',
      type: 'connector',
      kind: 'arrow',
      x1: 100,
      y1: 30,
      x2: 200,
      y2: 30,
      startAnchor: { elementId: 'boxA', side: 'right' },
      endAnchor: { elementId: 'boxB', side: 'left' },
      strokeColor: '#fff',
      strokeWidth: 2,
      dashed: false,
      createdAt: 2
    };

    const movedB = translateElement(boxB, 50, 40) as ShapeElement;
    const synced = syncAttachedConnectors([boxA, movedB, conn]);
    const syncedConn = synced[2] as ConnectorElement;
    expect(syncedConn.x2).toBe(250);
    expect(syncedConn.y2).toBe(70);
  });

  it('detects resize handles, resizes with minimum bounds, and snaps pen strokes to ruler edge', () => {
    const box: ShapeElement = {
      id: 'b1',
      type: 'shape',
      shape: 'rect',
      x: 10,
      y: 20,
      w: 100,
      h: 80,
      strokeColor: '#fff',
      fillColor: 'transparent',
      strokeWidth: 2,
      label: '',
      fontSize: 14,
      createdAt: 1
    };
    const handle = hitTestResizeHandle(box, { x: 110, y: 100 }, 8);
    expect(handle).toBe('se');
    const resized = resizeElementWithHandle(box, 'se', { x: 160, y: 140 }) as ShapeElement;
    expect(resized.w).toBe(150);
    expect(resized.h).toBe(120);

    // Horizontal ruler at y = 100
    const snapped = snapPointToRuler(
      { x: 120, y: 106 },
      { x: 50, y: 100, angle: 0, length: 300 },
      12
    );
    expect(snapped.x).toBeCloseTo(120, 5);
    expect(snapped.y).toBeCloseTo(100, 5);
  });
});

describe('Undo/Redo Command Stack', () => {
  it('supports push, undo, redo, branching clear, and max depth eviction', () => {
    const stack = new HistoryStack<{ count: number }>({ count: 0 }, 5);
    expect(stack.canUndo).toBe(false);
    expect(stack.canRedo).toBe(false);

    for (let i = 1; i <= 7; i++) {
      stack.push({ count: i });
    }
    expect(stack.state.count).toBe(7);
    expect(stack.undoCount).toBe(5); // capped at maxDepth = 5

    const u1 = stack.undo();
    expect(u1?.count).toBe(6);
    expect(stack.canRedo).toBe(true);

    const r1 = stack.redo();
    expect(r1?.count).toBe(7);

    // Pushing after undo clears redo branch
    stack.undo();
    stack.push({ count: 99 });
    expect(stack.canRedo).toBe(false);
    expect(stack.state.count).toBe(99);
  });
});

describe('SVG Export & Multi-Slide Lesson Serialization', () => {
  it('exports valid standalone Vector SVG containing graph curves, formulas, shapes, and strokes', () => {
    const lesson = createSampleLesson();
    const slide1 = lesson.slides[0]!;
    const svg = exportSlideToSvg(slide1, lesson.theme);

    expect(svg.startsWith('<?xml version="1.0"')).toBe(true);
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('</svg>');
    expect(svg).toContain('<clipPath');
    expect(svg).toContain('∫');
    expect(svg).toContain('<path ');
  });

  it('supports step-by-step playback partial SVG export via maxElements', () => {
    const lesson = createSampleLesson();
    const slide1 = lesson.slides[0]!;
    const fullSvg = exportSlideToSvg(slide1, 'chalkboard');
    const step1Svg = exportSlideToSvg(slide1, 'chalkboard', { maxElements: 1 });
    expect(step1Svg.length).toBeLessThan(fullSvg.length);
  });

  it('round-trips multi-slide lessons through JSON serialization and rejects malformed payloads', () => {
    const sample = createSampleLesson();
    expect(sample.slides.length).toBe(3);

    const serialized = serializeLesson(sample);
    const restored = deserializeLesson(serialized);
    expect(restored.ok).toBe(true);
    if (!restored.ok) return;

    expect(restored.doc.title).toBe(sample.title);
    expect(restored.doc.slides.length).toBe(3);
    expect(restored.doc.slides[1]!.elements.length).toBe(sample.slides[1]!.elements.length);

    expect(deserializeLesson('{not valid json').ok).toBe(false);
    expect(deserializeLesson(JSON.stringify({ slides: [] })).ok).toBe(false);
  });

  it('preserves connector attachments when translating a multi-selected diagram', () => {
    const box: ShapeElement = {
      id: 'b1',
      type: 'shape',
      shape: 'rect',
      x: 10,
      y: 10,
      w: 80,
      h: 40,
      strokeColor: '#fff',
      fillColor: 'transparent',
      strokeWidth: 2,
      label: '',
      fontSize: 14,
      createdAt: 1
    };
    const conn: ConnectorElement = {
      id: 'c1',
      type: 'connector',
      kind: 'arrow',
      x1: 90,
      y1: 30,
      x2: 180,
      y2: 30,
      startAnchor: { elementId: 'b1', side: 'right' },
      strokeColor: '#fff',
      strokeWidth: 2,
      dashed: false,
      createdAt: 2
    };
    const selected = new Set<string>(['b1', 'c1']);
    const moved: BoardElement[] = [box, conn].map((el) => translateElement(el, 25, 15, selected));
    const movedConn = moved[1] as ConnectorElement;
    expect(movedConn.startAnchor).toEqual({ elementId: 'b1', side: 'right' });
    expect(movedConn.x1).toBe(115);
  });

  it('centers and fits slide bounds cleanly inside the visible viewport', () => {
    const cam = computeFitCamera({ x: 40, y: 20, w: 940, h: 450 }, 960, 600);
    const tl = worldToScreen(40, 20, cam);
    const br = worldToScreen(980, 470, cam);

    expect(tl.x).toBeGreaterThanOrEqual(24);
    expect(tl.y).toBeGreaterThanOrEqual(24);
    expect(br.x).toBeLessThanOrEqual(960 - 24);
    expect(br.y).toBeLessThanOrEqual(600 - 24);
    expect(tl.x).toBeCloseTo(960 - br.x, 4);
    expect(tl.y).toBeCloseTo(600 - br.y, 4);
  });

  it('adapts bright chalkboard colors and dark formula cards for high contrast in Classroom theme', () => {
    expect(adaptColorForTheme('#f8fafc', 'classroom')).toBe('#0f172a');
    expect(adaptColorForTheme('#5eead4', 'classroom')).toBe('#0f766e');
    expect(adaptColorForTheme('#fde047', 'classroom')).toBe('#a16207');
    expect(adaptColorForTheme('#0f172a', 'chalkboard')).toBe('#f8fafc');
    expect(adaptColorForTheme('#fbbf24', 'classroom', 'highlighter')).toBe('#fbbf24');

    const darkCard = resolveFormulaThemeStyle(
      {
        id: 'f1',
        type: 'formula',
        x: 0,
        y: 0,
        w: 300,
        h: 90,
        source: 'x^2',
        fontSize: 22,
        color: '#5eead4',
        bgColor: 'rgba(18, 34, 30, 0.92)',
        borderColor: 'rgba(94, 234, 212, 0.45)',
        createdAt: 1
      },
      'classroom'
    );
    expect(darkCard.color).toBe('#0f766e');
    expect(darkCard.bgColor).toMatch(/^rgba\(2\d\d,\s*2\d\d,\s*2\d\d/);
  });
});
