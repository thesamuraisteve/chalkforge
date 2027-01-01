import type { LessonDocument, Slide, StrokePoint } from '../types.ts';

function makeCurvedStroke(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  startDeg: number,
  endDeg: number,
  steps = 22
): StrokePoint[] {
  const pts: StrokePoint[] = [];
  const t0 = 1700000000000;
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const rad = ((startDeg + (endDeg - startDeg) * frac) * Math.PI) / 180;
    pts.push({
      x: cx + Math.cos(rad) * rx,
      y: cy + Math.sin(rad) * ry,
      t: t0 + i * 18
    });
  }
  return pts;
}

export function createBlankSlide(index = 1): Slide {
  return {
    id: `slide_${Date.now().toString(36)}_${index}`,
    title: `Board ${index}`,
    background: 'dots',
    camera: { x: 80, y: 60, zoom: 1 },
    elements: [],
    createdAt: Date.now()
  };
}

export function createSampleLesson(): LessonDocument {
  const now = Date.now();

  const slide1: Slide = {
    id: 'slide_calculus',
    title: '1. Calculus: Derivatives & Tangents',
    background: 'grid',
    camera: { x: 50, y: 40, zoom: 0.92 },
    createdAt: now,
    elements: [
      {
        id: 'c_title',
        type: 'text',
        x: 40,
        y: 26,
        w: 580,
        h: 48,
        text: 'Lesson 1 — Derivatives & Instantaneous Rate of Change',
        fontSize: 26,
        color: '#f8fafc',
        createdAt: now + 10
      },
      {
        id: 'c_formula_def',
        type: 'formula',
        x: 40,
        y: 94,
        w: 390,
        h: 96,
        source: "f'(x) = \\lim_{h \\to 0} \\frac{f(x + h) - f(x)}{h}",
        fontSize: 24,
        color: '#5eead4',
        bgColor: 'rgba(18, 34, 30, 0.92)',
        borderColor: 'rgba(94, 234, 212, 0.45)',
        createdAt: now + 20
      },
      {
        id: 'c_formula_ftc',
        type: 'formula',
        x: 40,
        y: 210,
        w: 390,
        h: 96,
        source: '\\int_a^b f(x)\\,dx = F(b) - F(a)',
        fontSize: 24,
        color: '#fcd34d',
        bgColor: 'rgba(30, 28, 18, 0.90)',
        borderColor: 'rgba(252, 211, 77, 0.42)',
        createdAt: now + 30
      },
      {
        id: 'c_graph',
        type: 'graph',
        x: 470,
        y: 90,
        w: 510,
        h: 370,
        title: 'f(x) = sin(x)  vs  f\'(x) = cos(x)  &  0.25x² - 1',
        xMin: -6.5,
        xMax: 6.5,
        yMin: -3.2,
        yMax: 3.2,
        showGrid: true,
        showIntersections: true,
        inspectX: 1.57,
        functions: [
          { id: 'fn_sin', expression: 'sin(x)', color: '#38bdf8', visible: true, label: 'sin(x)' },
          { id: 'fn_cos', expression: 'cos(x)', color: '#f472b6', visible: true, label: 'cos(x)' },
          {
            id: 'fn_quad',
            expression: '0.25*x^2 - 1',
            color: '#a3e635',
            visible: true,
            label: '0.25x^2 - 1'
          }
        ],
        createdAt: now + 40
      },
      {
        id: 'c_sticky',
        type: 'sticky',
        x: 40,
        y: 330,
        w: 245,
        h: 135,
        text: 'Key Insight:\nWherever sin(x) hits a peak (slope = 0), cos(x) crosses the x-axis!\nTry hovering the graph or scrubbing playback.',
        color: '#fef08a',
        textColor: '#1e293b',
        fontSize: 14,
        createdAt: now + 50
      },
      {
        id: 'c_arrow_note',
        type: 'connector',
        kind: 'arrow',
        x1: 285,
        y1: 397,
        x2: 470,
        y2: 275,
        startAnchor: { elementId: 'c_sticky', side: 'right' },
        endAnchor: { elementId: 'c_graph', side: 'left' },
        strokeColor: '#fde047',
        strokeWidth: 2.6,
        dashed: true,
        createdAt: now + 60
      },
      {
        id: 'c_callout_ring',
        type: 'stroke',
        tool: 'highlighter',
        color: '#fbbf24',
        width: 14,
        opacity: 0.35,
        points: [
          { x: 42, y: 58, t: 1 },
          { x: 240, y: 58, t: 120 },
          { x: 460, y: 56, t: 240 },
          { x: 605, y: 58, t: 360 }
        ],
        createdAt: now + 70
      }
    ]
  };

  const slide2: Slide = {
    id: 'slide_algorithms',
    title: '2. Algorithms: Binary Search & Big-O',
    background: 'dots',
    camera: { x: 45, y: 35, zoom: 0.92 },
    createdAt: now + 100,
    elements: [
      {
        id: 'a_title',
        type: 'text',
        x: 36,
        y: 22,
        w: 620,
        h: 46,
        text: 'Lesson 2 — Binary Search Decision Flow & O(log₂ n) Growth',
        fontSize: 25,
        color: '#f8fafc',
        createdAt: now + 110
      },
      {
        id: 'a_start',
        type: 'shape',
        shape: 'rect',
        x: 60,
        y: 96,
        w: 210,
        h: 58,
        strokeColor: '#38bdf8',
        fillColor: 'rgba(56, 189, 248, 0.14)',
        strokeWidth: 2.2,
        label: 'mid = floor((lo + hi) / 2)',
        fontSize: 15,
        createdAt: now + 120
      },
      {
        id: 'a_check',
        type: 'shape',
        shape: 'diamond',
        x: 60,
        y: 204,
        w: 210,
        h: 112,
        strokeColor: '#f59e0b',
        fillColor: 'rgba(245, 158, 11, 0.14)',
        strokeWidth: 2.2,
        label: 'A[mid] == target?',
        fontSize: 15,
        createdAt: now + 130
      },
      {
        id: 'a_found',
        type: 'shape',
        shape: 'ellipse',
        x: 326,
        y: 228,
        w: 150,
        h: 64,
        strokeColor: '#34d399',
        fillColor: 'rgba(52, 211, 153, 0.16)',
        strokeWidth: 2.2,
        label: 'Return mid ✓',
        fontSize: 15,
        createdAt: now + 140
      },
      {
        id: 'a_halve',
        type: 'shape',
        shape: 'rect',
        x: 50,
        y: 368,
        w: 230,
        h: 64,
        strokeColor: '#c084fc',
        fillColor: 'rgba(192, 132, 252, 0.14)',
        strokeWidth: 2.2,
        label: 'Discard half: lo or hi = mid ± 1',
        fontSize: 14,
        createdAt: now + 150
      },
      {
        id: 'a_conn1',
        type: 'connector',
        kind: 'arrow',
        x1: 165,
        y1: 154,
        x2: 165,
        y2: 204,
        startAnchor: { elementId: 'a_start', side: 'bottom' },
        endAnchor: { elementId: 'a_check', side: 'top' },
        strokeColor: '#94a3b8',
        strokeWidth: 2.4,
        dashed: false,
        createdAt: now + 160
      },
      {
        id: 'a_conn2',
        type: 'connector',
        kind: 'arrow',
        x1: 270,
        y1: 260,
        x2: 326,
        y2: 260,
        startAnchor: { elementId: 'a_check', side: 'right' },
        endAnchor: { elementId: 'a_found', side: 'left' },
        strokeColor: '#34d399',
        strokeWidth: 2.4,
        dashed: false,
        createdAt: now + 170
      },
      {
        id: 'a_conn3',
        type: 'connector',
        kind: 'arrow',
        x1: 165,
        y1: 316,
        x2: 165,
        y2: 368,
        startAnchor: { elementId: 'a_check', side: 'bottom' },
        endAnchor: { elementId: 'a_halve', side: 'top' },
        strokeColor: '#f59e0b',
        strokeWidth: 2.4,
        dashed: false,
        createdAt: now + 180
      },
      {
        id: 'a_formula',
        type: 'formula',
        x: 520,
        y: 86,
        w: 455,
        h: 82,
        source: 'T(n) = T(\\frac{n}{2}) + O(1) \\Rightarrow O(\\log_2 n)',
        fontSize: 22,
        color: '#a78bfa',
        bgColor: 'rgba(26, 20, 40, 0.92)',
        borderColor: 'rgba(167, 139, 250, 0.45)',
        createdAt: now + 190
      },
      {
        id: 'a_graph',
        type: 'graph',
        x: 520,
        y: 186,
        w: 455,
        h: 290,
        title: 'Complexity: log2(x) vs sqrt(x) vs x/4',
        xMin: 0.2,
        xMax: 32,
        yMin: -0.5,
        yMax: 8.5,
        showGrid: true,
        showIntersections: true,
        inspectX: 16,
        functions: [
          { id: 'fn_log', expression: 'log2(x)', color: '#34d399', visible: true, label: 'log2(n)' },
          { id: 'fn_sqrt', expression: 'sqrt(x)', color: '#fbbf24', visible: true, label: 'sqrt(n)' },
          { id: 'fn_lin', expression: 'x/4', color: '#f87171', visible: true, label: 'n/4' }
        ],
        createdAt: now + 200
      }
    ]
  };

  const slide3: Slide = {
    id: 'slide_trig',
    title: '3. Geometry: Unit Circle & Matrices',
    background: 'isometric',
    camera: { x: 60, y: 40, zoom: 0.95 },
    createdAt: now + 200,
    elements: [
      {
        id: 't_title',
        type: 'text',
        x: 36,
        y: 22,
        w: 580,
        h: 46,
        text: 'Lesson 3 — 2D Rotation Matrix & Unit Circle Identity',
        fontSize: 25,
        color: '#f8fafc',
        createdAt: now + 210
      },
      {
        id: 't_circle',
        type: 'shape',
        shape: 'ellipse',
        x: 110,
        y: 115,
        w: 240,
        h: 240,
        strokeColor: '#38bdf8',
        fillColor: 'rgba(56, 189, 248, 0.08)',
        strokeWidth: 2.5,
        label: '',
        fontSize: 16,
        createdAt: now + 220
      },
      {
        id: 't_radius',
        type: 'connector',
        kind: 'arrow',
        x1: 230,
        y1: 235,
        x2: 315,
        y2: 150,
        strokeColor: '#f472b6',
        strokeWidth: 3,
        dashed: false,
        createdAt: now + 230
      },
      {
        id: 't_arc',
        type: 'stroke',
        tool: 'pen',
        color: '#fde047',
        width: 3,
        opacity: 1,
        points: makeCurvedStroke(230, 235, 52, 52, -45, 0, 16),
        createdAt: now + 240
      },
      {
        id: 't_formula_id',
        type: 'formula',
        x: 420,
        y: 115,
        w: 440,
        h: 88,
        source: '\\sin^2(\\theta) + \\cos^2(\\theta) = 1',
        fontSize: 25,
        color: '#38bdf8',
        bgColor: 'rgba(15, 29, 40, 0.9)',
        borderColor: 'rgba(56, 189, 248, 0.45)',
        createdAt: now + 250
      },
      {
        id: 't_formula_mat',
        type: 'formula',
        x: 420,
        y: 225,
        w: 440,
        h: 130,
        source: 'R(\\theta) = \\begin{bmatrix} \\cos\\theta & -\\sin\\theta \\\\ \\sin\\theta & \\cos\\theta \\end{bmatrix}',
        fontSize: 22,
        color: '#f472b6',
        bgColor: 'rgba(38, 18, 32, 0.9)',
        borderColor: 'rgba(244, 114, 182, 0.45)',
        createdAt: now + 260
      },
      {
        id: 't_sticky',
        type: 'sticky',
        x: 110,
        y: 382,
        w: 260,
        h: 98,
        text: 'Tip: Toggle the Protractor & Ruler tools in the top bar to measure θ = 45° live on the board!',
        color: '#bbf7d0',
        textColor: '#14532d',
        fontSize: 14,
        createdAt: now + 270
      }
    ]
  };

  return {
    version: 1,
    title: 'Calculus & Algorithms Lesson Demo',
    theme: 'chalkboard',
    activeSlideId: slide1.id,
    slides: [slide1, slide2, slide3],
    updatedAt: now
  };
}
