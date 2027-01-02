import {
  THEME_PALETTES,
  generateId,
  type AddonId,
  type BoardElement,
  type ChartDatum,
  type ChartElement,
  type CodeElement,
  type ConnectorElement,
  type FormulaElement,
  type GraphElement,
  type ShapeElement,
  type TableElement,
  type TextElement,
  type ThemeMode
} from '../types.ts';
import { compileExpression, evaluateAST, parseExpression } from '../math/parser.ts';

export interface AddonDefinition {
  id: AddonId;
  name: string;
  shortName: string;
  icon: string;
  category: 'Tools' | 'STEM' | 'Visuals' | 'Classroom';
  kind: 'widget' | 'stamp-pack';
  description: string;
}

export const BUILTIN_ADDONS: AddonDefinition[] = [
  {
    id: 'scientific-calculator',
    name: 'Scientific & Graphing Calculator',
    shortName: 'Calculator',
    icon: '🧮',
    category: 'STEM',
    kind: 'widget',
    description:
      'Evaluate sin, cos, sqrt, log, pi & powers with 1-click "Plot on Board" to send equations straight to a Graph card.'
  },
  {
    id: 'classroom-timer',
    name: 'Classroom Timer & Stopwatch',
    shortName: 'Timer',
    icon: '⏱',
    category: 'Classroom',
    kind: 'widget',
    description:
      'Dockable countdown presets (1m / 3m / 5m / 10m + custom) and stopwatch with subtle completion chime.'
  },
  {
    id: 'stem-formulas',
    name: 'STEM Formula & Symbol Stamp Pack',
    shortName: 'Formulas',
    icon: '∑',
    category: 'STEM',
    kind: 'stamp-pack',
    description:
      '1-click categorized formula stamps for Calculus, Physics, Chemistry, Linear Algebra, and Statistics.'
  },
  {
    id: 'data-chart-builder',
    name: 'Data Table & Mini Chart Builder',
    shortName: 'Charts & Tables',
    icon: '📊',
    category: 'Visuals',
    kind: 'stamp-pack',
    description:
      'Enter quick Label, Value rows and stamp editable Bar Charts or Data Tables directly onto the board.'
  },
  {
    id: 'code-stencils',
    name: 'Code & Algorithm Stencil Pack',
    shortName: 'Code & Stencils',
    icon: '💻',
    category: 'Tools',
    kind: 'stamp-pack',
    description:
      'Stamp syntax-highlighted code blocks, Binary Trees, Flowcharts, Venn Diagrams, T-Charts, Unit Circles & Coordinate Planes.'
  },
  {
    id: 'live-poll',
    name: 'Live Class Poll / Exit Ticket',
    shortName: 'Live Poll',
    icon: '🗳',
    category: 'Classroom',
    kind: 'widget',
    description:
      'Interactive A / B / C / D classroom response counter with live percentage bars and 1-click Stamp to Board.'
  }
];

export class AddonRegistry {
  private readonly definitions = new Map<AddonId, AddonDefinition>();
  private readonly enabledState = new Map<AddonId, boolean>();

  constructor(initialEnabled?: Partial<Record<AddonId, boolean>>) {
    for (const def of BUILTIN_ADDONS) {
      this.definitions.set(def.id, def);
      this.enabledState.set(def.id, initialEnabled?.[def.id] ?? true);
    }
  }

  register(def: AddonDefinition, enabled = true): void {
    this.definitions.set(def.id, def);
    if (!this.enabledState.has(def.id)) {
      this.enabledState.set(def.id, enabled);
    }
  }

  list(): AddonDefinition[] {
    return Array.from(this.definitions.values());
  }

  get(id: AddonId): AddonDefinition | undefined {
    return this.definitions.get(id);
  }

  isEnabled(id: AddonId): boolean {
    return this.enabledState.get(id) ?? false;
  }

  enable(id: AddonId): boolean {
    if (!this.definitions.has(id)) return false;
    this.enabledState.set(id, true);
    return true;
  }

  disable(id: AddonId): boolean {
    if (!this.definitions.has(id)) return false;
    this.enabledState.set(id, false);
    return true;
  }

  toggle(id: AddonId): boolean {
    const next = !this.isEnabled(id);
    if (this.definitions.has(id)) {
      this.enabledState.set(id, next);
    }
    return next;
  }

  getEnabled(): AddonDefinition[] {
    return this.list().filter((d) => this.isEnabled(d.id));
  }

  exportState(): Record<AddonId, boolean> {
    const out = {} as Record<AddonId, boolean>;
    for (const id of this.definitions.keys()) {
      out[id] = this.isEnabled(id);
    }
    return out;
  }

  syncState(state: Partial<Record<AddonId, boolean>>): void {
    for (const id of this.definitions.keys()) {
      if (typeof state[id] === 'boolean') {
        this.enabledState.set(id, state[id]!);
      }
    }
  }
}

// ============================================================================
// 1. Scientific & Graphing Calculator Evaluator
// ============================================================================

export type AngleMode = 'rad' | 'deg';

export interface CalcEvaluation {
  ok: true;
  value: number;
  formatted: string;
}

export interface CalcError {
  ok: false;
  error: string;
}

export type CalcOutcome = CalcEvaluation | CalcError;

/**
 * Safely evaluates a scientific calculator expression (no eval/new Function).
 * Supports DEG/RAD angle conversion for trig functions and optional Ans substitution.
 */
export function evaluateCalculatorExpression(
  raw: string,
  options: { angleMode?: AngleMode; ans?: number } = {}
): CalcOutcome {
  const angleMode = options.angleMode ?? 'rad';
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, error: 'Enter an expression' };

  let expr = trimmed;
  if (angleMode === 'deg') {
    // Wrap arguments of sin/cos/tan/sec/csc/cot with *(pi/180)
    expr = convertTrigToDegrees(expr);
  }

  const parsed = parseExpression(expr);
  if (!parsed.ok) {
    return { ok: false, error: parsed.error };
  }

  const vars: Record<string, number> = {};
  if (options.ans !== undefined && Number.isFinite(options.ans)) {
    vars.ans = options.ans;
  }

  const val = evaluateAST(parsed.ast, vars);
  if (!Number.isFinite(val)) {
    // Check if expression uses x (plottable function!)
    const compiled = compileExpression(trimmed);
    if (compiled.ok && Number.isFinite(compiled.fn(1))) {
      return {
        ok: false,
        error: 'Contains variable x — click "Plot on Board" to graph f(x)!'
      };
    }
    return { ok: false, error: 'Undefined result (check domain or division by 0)' };
  }

  const cleaned = Math.abs(val) < 1e-12 ? 0 : val;
  const formatted =
    Math.abs(cleaned) >= 1e9 || (Math.abs(cleaned) > 0 && Math.abs(cleaned) < 1e-6)
      ? cleaned.toExponential(6)
      : Number(cleaned.toPrecision(10)).toString();

  return { ok: true, value: cleaned, formatted };
}

function convertTrigToDegrees(input: string): string {
  const trigNames = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot']);
  let out = '';
  let i = 0;
  while (i < input.length) {
    const rest = input.slice(i);
    const match = /^([a-zA-Z]+)\s*\(/.exec(rest);
    if (match && trigNames.has(match[1]!.toLowerCase())) {
      const fnName = match[1]!;
      const openIdx = i + match[0].length - 1;
      let depth = 0;
      let closeIdx = -1;
      for (let j = openIdx; j < input.length; j++) {
        if (input[j] === '(') depth++;
        else if (input[j] === ')') {
          depth--;
          if (depth === 0) {
            closeIdx = j;
            break;
          }
        }
      }
      if (closeIdx > openIdx) {
        const inner = input.slice(openIdx + 1, closeIdx);
        out += `${fnName}((${convertTrigToDegrees(inner)})*(pi/180))`;
        i = closeIdx + 1;
        continue;
      }
    }
    out += input[i]!;
    i++;
  }
  return out;
}

export function createPlottedGraphFromExpression(
  expression: string,
  centerX: number,
  centerY: number
): GraphElement {
  const clean = expression.trim() || 'sin(x)';
  return {
    id: generateId('grp'),
    type: 'graph',
    x: Math.round(centerX - 230),
    y: Math.round(centerY - 160),
    w: 460,
    h: 320,
    title: `f(x) = ${clean}`,
    xMin: -6.5,
    xMax: 6.5,
    yMin: -4,
    yMax: 4,
    showGrid: true,
    showIntersections: true,
    inspectX: null,
    functions: [
      {
        id: generateId('fn'),
        expression: clean,
        color: '#38bdf8',
        visible: true,
        label: clean
      }
    ],
    createdAt: Date.now()
  };
}

// ============================================================================
// 2. STEM Formula & Symbol Stamp Pack
// ============================================================================

export type FormulaCategory =
  | 'Calculus'
  | 'Physics'
  | 'Chemistry'
  | 'Linear Algebra'
  | 'Statistics';

export interface FormulaStamp {
  id: string;
  category: FormulaCategory;
  name: string;
  source: string;
  color: string;
  width?: number;
  height?: number;
}

export const FORMULA_CATEGORIES: FormulaCategory[] = [
  'Calculus',
  'Physics',
  'Chemistry',
  'Linear Algebra',
  'Statistics'
];

export const STEM_FORMULA_STAMPS: FormulaStamp[] = [
  // Calculus
  {
    id: 'calc_deriv',
    category: 'Calculus',
    name: 'Derivative Limit',
    source: "f'(x) = \\lim_{h \\to 0} \\frac{f(x + h) - f(x)}{h}",
    color: '#5eead4',
    width: 390,
    height: 94
  },
  {
    id: 'calc_ftc',
    category: 'Calculus',
    name: 'Fundamental Theorem',
    source: '\\int_a^b f(x)\\,dx = F(b) - F(a)',
    color: '#38bdf8',
    width: 360,
    height: 92
  },
  {
    id: 'calc_ibp',
    category: 'Calculus',
    name: 'Integration by Parts',
    source: '\\int u\\,dv = uv - \\int v\\,du',
    color: '#a78bfa',
    width: 340,
    height: 88
  },
  {
    id: 'calc_taylor',
    category: 'Calculus',
    name: 'Taylor Series',
    source: 'f(x) = \\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!}(x - a)^n',
    color: '#fbbf24',
    width: 410,
    height: 100
  },
  // Physics
  {
    id: 'phys_newton',
    category: 'Physics',
    name: "Newton's 2nd Law",
    source: '\\Sigma F = m \\cdot a',
    color: '#38bdf8',
    width: 260,
    height: 82
  },
  {
    id: 'phys_ke',
    category: 'Physics',
    name: 'Kinetic Energy',
    source: 'E_k = \\frac{1}{2} m v^2',
    color: '#34d399',
    width: 270,
    height: 92
  },
  {
    id: 'phys_kinematics',
    category: 'Physics',
    name: 'Kinematic Displacement',
    source: '\\Delta x = v_0 t + \\frac{1}{2} a t^2',
    color: '#fbbf24',
    width: 340,
    height: 94
  },
  {
    id: 'phys_coulomb',
    category: 'Physics',
    name: "Coulomb's Law",
    source: 'F = k_e \\frac{q_1 q_2}{r^2}',
    color: '#f472b6',
    width: 280,
    height: 96
  },
  // Chemistry
  {
    id: 'chem_gas',
    category: 'Chemistry',
    name: 'Ideal Gas Law',
    source: 'P V = n R T',
    color: '#5eead4',
    width: 250,
    height: 82
  },
  {
    id: 'chem_ph',
    category: 'Chemistry',
    name: 'pH Definition',
    source: '\\mathrm{pH} = -\\log_{10}[H^+]',
    color: '#a3e635',
    width: 300,
    height: 84
  },
  {
    id: 'chem_gibbs',
    category: 'Chemistry',
    name: 'Gibbs Free Energy',
    source: '\\Delta G = \\Delta H - T \\Delta S',
    color: '#fb923c',
    width: 320,
    height: 84
  },
  {
    id: 'chem_arrhenius',
    category: 'Chemistry',
    name: 'Arrhenius Equation',
    source: 'k = A e^{-\\frac{E_a}{RT}}',
    color: '#c084fc',
    width: 290,
    height: 94
  },
  // Linear Algebra
  {
    id: 'la_rot',
    category: 'Linear Algebra',
    name: '2D Rotation Matrix',
    source: 'R(\\theta) = \\begin{bmatrix} \\cos\\theta & -\\sin\\theta \\\\ \\sin\\theta & \\cos\\theta \\end{bmatrix}',
    color: '#f472b6',
    width: 420,
    height: 124
  },
  {
    id: 'la_eigen',
    category: 'Linear Algebra',
    name: 'Eigenvalue Equation',
    source: 'A v = \\lambda v \\Rightarrow \\det(A - \\lambda I) = 0',
    color: '#38bdf8',
    width: 420,
    height: 86
  },
  {
    id: 'la_dot',
    category: 'Linear Algebra',
    name: 'Dot Product & Angle',
    source: 'u \\cdot v = |u|\\,|v|\\cos(\\theta)',
    color: '#5eead4',
    width: 340,
    height: 84
  },
  {
    id: 'la_det',
    category: 'Linear Algebra',
    name: '2x2 Determinant',
    source: '\\det\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix} = ad - bc',
    color: '#fbbf24',
    width: 370,
    height: 118
  },
  // Statistics
  {
    id: 'stat_std',
    category: 'Statistics',
    name: 'Standard Deviation',
    source: '\\sigma = \\sqrt{\\frac{1}{N} \\sum_{i=1}^N (x_i - \\mu)^2}',
    color: '#34d399',
    width: 380,
    height: 104
  },
  {
    id: 'stat_bayes',
    category: 'Statistics',
    name: "Bayes' Theorem",
    source: 'P(A|B) = \\frac{P(B|A)\\,P(A)}{P(B)}',
    color: '#a78bfa',
    width: 360,
    height: 98
  },
  {
    id: 'stat_zscore',
    category: 'Statistics',
    name: 'Z-Score',
    source: 'z = \\frac{x - \\mu}{\\sigma}',
    color: '#38bdf8',
    width: 240,
    height: 94
  },
  {
    id: 'stat_quad',
    category: 'Statistics',
    name: 'Quadratic Formula',
    source: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
    color: '#fbbf24',
    width: 340,
    height: 96
  }
];

export function createFormulaStampElement(
  stamp: FormulaStamp,
  centerX: number,
  centerY: number,
  theme: ThemeMode
): FormulaElement {
  const w = stamp.width ?? 340;
  const h = stamp.height ?? 92;
  const light = THEME_PALETTES[theme].isLight;
  return {
    id: generateId('frm'),
    type: 'formula',
    x: Math.round(centerX - w / 2),
    y: Math.round(centerY - h / 2),
    w,
    h,
    source: stamp.source,
    fontSize: 22,
    color: stamp.color,
    bgColor: light ? 'rgba(241, 245, 249, 0.96)' : 'rgba(18, 28, 34, 0.92)',
    borderColor: light ? 'rgba(37, 99, 235, 0.35)' : 'rgba(94, 234, 212, 0.45)',
    createdAt: Date.now()
  };
}

// ============================================================================
// 3. Data Table & Mini Chart Stamp Builder
// ============================================================================

export const CHART_BAR_PALETTE = [
  '#38bdf8',
  '#5eead4',
  '#a78bfa',
  '#fbbf24',
  '#f472b6',
  '#34d399',
  '#fb923c',
  '#f87171'
];

export function parseLabelValueRows(raw: string): ChartDatum[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const out: ChartDatum[] = [];

  for (const line of lines) {
    const parts = line.split(/,|\t|:/).map((p) => p.trim());
    if (parts.length < 2) continue;
    const label = parts[0]!;
    const val = Number(parts[1]!.replace(/%$/, ''));
    if (!label || !Number.isFinite(val)) continue;
    out.push({
      label,
      value: val,
      color: CHART_BAR_PALETTE[out.length % CHART_BAR_PALETTE.length]!
    });
  }
  return out;
}

export function parseTableRows(raw: string): { headers: string[]; rows: string[][] } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return {
      headers: ['Item', 'Value'],
      rows: [
        ['Trial A', '12'],
        ['Trial B', '18']
      ]
    };
  }

  const parsed = lines.map((line) => line.split(/,|\t/).map((cell) => cell.trim()));
  const colCount = Math.max(2, ...parsed.map((r) => r.length));
  const normalize = (row: string[]) => {
    const copy = row.slice(0, colCount);
    while (copy.length < colCount) copy.push('');
    return copy;
  };

  // If every second cell in first row is numeric, treat all lines as data with default headers
  const firstSecondNum = parsed[0] && parsed[0].length === 2 && Number.isFinite(Number(parsed[0][1]));
  if (firstSecondNum) {
    return {
      headers: ['Category', 'Value'],
      rows: parsed.map(normalize)
    };
  }

  const headers = normalize(parsed[0]!);
  const rows = parsed.slice(1).map(normalize);
  return {
    headers,
    rows: rows.length > 0 ? rows : [Array(colCount).fill('—')]
  };
}

export function createBarChartElement(
  title: string,
  rawRows: string,
  centerX: number,
  centerY: number,
  accentColor = '#38bdf8'
): ChartElement {
  const items = parseLabelValueRows(rawRows);
  const safeItems: ChartDatum[] =
    items.length > 0
      ? items
      : [
          { label: 'Group A', value: 78, color: CHART_BAR_PALETTE[0]! },
          { label: 'Group B', value: 92, color: CHART_BAR_PALETTE[1]! },
          { label: 'Group C', value: 64, color: CHART_BAR_PALETTE[2]! },
          { label: 'Group D', value: 85, color: CHART_BAR_PALETTE[3]! }
        ];
  const w = Math.max(360, Math.min(540, safeItems.length * 76 + 80));
  const h = 280;
  return {
    id: generateId('cht'),
    type: 'chart',
    x: Math.round(centerX - w / 2),
    y: Math.round(centerY - h / 2),
    w,
    h,
    title: title.trim() || 'Class Data Chart',
    chartKind: 'bar',
    items: safeItems,
    accentColor,
    createdAt: Date.now()
  };
}

export function createDataTableElement(
  title: string,
  rawRows: string,
  centerX: number,
  centerY: number,
  accentColor = '#5eead4'
): TableElement {
  const { headers, rows } = parseTableRows(rawRows);
  const w = Math.max(300, Math.min(560, headers.length * 124));
  const h = Math.max(150, 44 + 34 + rows.length * 32 + 12);
  return {
    id: generateId('tbl'),
    type: 'table',
    x: Math.round(centerX - w / 2),
    y: Math.round(centerY - h / 2),
    w,
    h,
    title: title.trim() || 'Data Table',
    headers,
    rows,
    accentColor,
    createdAt: Date.now()
  };
}

// ============================================================================
// 4. Code & Algorithm Stencil Pack + Lesson Templates
// ============================================================================

export type StencilPresetId =
  | 'code-python'
  | 'code-ts'
  | 'binary-tree'
  | 'flowchart'
  | 'venn-diagram'
  | 't-chart'
  | 'unit-circle'
  | 'coordinate-plane';

export interface StencilMeta {
  id: StencilPresetId;
  name: string;
  badge: string;
  description: string;
}

export const STENCIL_PRESETS: StencilMeta[] = [
  {
    id: 'code-python',
    name: 'Python Code Block',
    badge: 'Code',
    description: 'Syntax-highlighted Python binary search card'
  },
  {
    id: 'code-ts',
    name: 'TypeScript Code Block',
    badge: 'Code',
    description: 'Syntax-highlighted TypeScript recursion card'
  },
  {
    id: 'binary-tree',
    name: 'Binary Tree Nodes',
    badge: 'CS',
    description: 'Root + 2 children + 2 leaves with smart connectors'
  },
  {
    id: 'flowchart',
    name: 'Flowchart Sequence',
    badge: 'Flow',
    description: 'Start, Process, Decision Diamond & End connected'
  },
  {
    id: 'venn-diagram',
    name: 'Venn Diagram',
    badge: 'Template',
    description: '2 overlapping tinted sets with editable titles'
  },
  {
    id: 't-chart',
    name: 'T-Chart Comparison',
    badge: 'Template',
    description: 'Clean Pros / Cons or Compare / Contrast board layout'
  },
  {
    id: 'unit-circle',
    name: 'Unit Circle Template',
    badge: 'Math',
    description: 'Circle, X/Y axes, radius vector & angle labels'
  },
  {
    id: 'coordinate-plane',
    name: 'Coordinate Plane',
    badge: 'Math',
    description: '4-quadrant labeled Cartesian axes ready for plotting'
  }
];

export function createCodeBlockElement(
  language: 'python' | 'typescript',
  centerX: number,
  centerY: number
): CodeElement {
  const isPy = language === 'python';
  const code = isPy
    ? [
        'def binary_search(arr, target):',
        '    lo, hi = 0, len(arr) - 1',
        '    while lo <= hi:',
        '        mid = (lo + hi) // 2',
        '        if arr[mid] == target:',
        '            return mid',
        '        if arr[mid] < target:',
        '            lo = mid + 1',
        '        else:',
        '            hi = mid - 1',
        '    return -1'
      ].join('\n')
    : [
        'function factorial(n: number): number {',
        '  // Base case',
        '  if (n <= 1) return 1;',
        '  return n * factorial(n - 1);',
        '}',
        '',
        'console.log("5! =", factorial(5));'
      ].join('\n');

  const w = 390;
  const h = isPy ? 276 : 210;
  return {
    id: generateId('cod'),
    type: 'code',
    x: Math.round(centerX - w / 2),
    y: Math.round(centerY - h / 2),
    w,
    h,
    title: isPy ? 'binary_search.py' : 'recursion.ts',
    language: isPy ? 'python' : 'typescript',
    code,
    fontSize: 13.5,
    createdAt: Date.now()
  };
}

export function createStencilElements(
  preset: StencilPresetId,
  centerX: number,
  centerY: number,
  theme: ThemeMode
): BoardElement[] {
  const now = Date.now();
  const ink = THEME_PALETTES[theme].defaultInk;

  if (preset === 'code-python') {
    return [createCodeBlockElement('python', centerX, centerY)];
  }
  if (preset === 'code-ts') {
    return [createCodeBlockElement('typescript', centerX, centerY)];
  }

  if (preset === 'binary-tree') {
    const r = 56;
    const root: ShapeElement = {
      id: generateId('shp'),
      type: 'shape',
      shape: 'ellipse',
      x: Math.round(centerX - r / 2),
      y: Math.round(centerY - 125),
      w: r,
      h: r,
      strokeColor: '#38bdf8',
      fillColor: 'rgba(56, 189, 248, 0.16)',
      strokeWidth: 2.2,
      label: '50',
      fontSize: 16,
      createdAt: now
    };
    const left: ShapeElement = {
      ...root,
      id: generateId('shp'),
      x: Math.round(centerX - 120 - r / 2),
      y: Math.round(centerY - 25),
      strokeColor: '#5eead4',
      fillColor: 'rgba(94, 234, 212, 0.16)',
      label: '25',
      createdAt: now + 1
    };
    const right: ShapeElement = {
      ...root,
      id: generateId('shp'),
      x: Math.round(centerX + 120 - r / 2),
      y: Math.round(centerY - 25),
      strokeColor: '#5eead4',
      fillColor: 'rgba(94, 234, 212, 0.16)',
      label: '75',
      createdAt: now + 2
    };
    const leafL: ShapeElement = {
      ...root,
      id: generateId('shp'),
      x: Math.round(centerX - 175 - r / 2),
      y: Math.round(centerY + 75),
      strokeColor: '#a78bfa',
      fillColor: 'rgba(167, 139, 250, 0.16)',
      label: '12',
      createdAt: now + 3
    };
    const leafR: ShapeElement = {
      ...root,
      id: generateId('shp'),
      x: Math.round(centerX - 65 - r / 2),
      y: Math.round(centerY + 75),
      strokeColor: '#a78bfa',
      fillColor: 'rgba(167, 139, 250, 0.16)',
      label: '37',
      createdAt: now + 4
    };
    const makeEdge = (from: ShapeElement, to: ShapeElement, offset: number): ConnectorElement => ({
      id: generateId('con'),
      type: 'connector',
      kind: 'arrow',
      x1: from.x + from.w / 2,
      y1: from.y + from.h,
      x2: to.x + to.w / 2,
      y2: to.y,
      startAnchor: { elementId: from.id, side: 'bottom' },
      endAnchor: { elementId: to.id, side: 'top' },
      strokeColor: '#94a3b8',
      strokeWidth: 2.2,
      dashed: false,
      createdAt: now + offset
    });

    return [
      root,
      left,
      right,
      leafL,
      leafR,
      makeEdge(root, left, 5),
      makeEdge(root, right, 6),
      makeEdge(left, leafL, 7),
      makeEdge(left, leafR, 8)
    ];
  }

  if (preset === 'flowchart') {
    const start: ShapeElement = {
      id: generateId('shp'),
      type: 'shape',
      shape: 'ellipse',
      x: Math.round(centerX - 75),
      y: Math.round(centerY - 170),
      w: 150,
      h: 52,
      strokeColor: '#34d399',
      fillColor: 'rgba(52, 211, 153, 0.16)',
      strokeWidth: 2.2,
      label: 'Start',
      fontSize: 15,
      createdAt: now
    };
    const proc: ShapeElement = {
      id: generateId('shp'),
      type: 'shape',
      shape: 'rect',
      x: Math.round(centerX - 95),
      y: Math.round(centerY - 78),
      w: 190,
      h: 56,
      strokeColor: '#38bdf8',
      fillColor: 'rgba(56, 189, 248, 0.15)',
      strokeWidth: 2.2,
      label: 'Process Step',
      fontSize: 15,
      createdAt: now + 1
    };
    const dec: ShapeElement = {
      id: generateId('shp'),
      type: 'shape',
      shape: 'diamond',
      x: Math.round(centerX - 90),
      y: Math.round(centerY + 20),
      w: 180,
      h: 96,
      strokeColor: '#fbbf24',
      fillColor: 'rgba(251, 191, 36, 0.15)',
      strokeWidth: 2.2,
      label: 'Condition?',
      fontSize: 15,
      createdAt: now + 2
    };
    const end: ShapeElement = {
      id: generateId('shp'),
      type: 'shape',
      shape: 'ellipse',
      x: Math.round(centerX + 140),
      y: Math.round(centerY + 42),
      w: 130,
      h: 52,
      strokeColor: '#f472b6',
      fillColor: 'rgba(244, 114, 182, 0.16)',
      strokeWidth: 2.2,
      label: 'Output',
      fontSize: 15,
      createdAt: now + 3
    };
    const c1: ConnectorElement = {
      id: generateId('con'),
      type: 'connector',
      kind: 'arrow',
      x1: centerX,
      y1: start.y + start.h,
      x2: centerX,
      y2: proc.y,
      startAnchor: { elementId: start.id, side: 'bottom' },
      endAnchor: { elementId: proc.id, side: 'top' },
      strokeColor: '#94a3b8',
      strokeWidth: 2.2,
      dashed: false,
      createdAt: now + 4
    };
    const c2: ConnectorElement = {
      id: generateId('con'),
      type: 'connector',
      kind: 'arrow',
      x1: centerX,
      y1: proc.y + proc.h,
      x2: centerX,
      y2: dec.y,
      startAnchor: { elementId: proc.id, side: 'bottom' },
      endAnchor: { elementId: dec.id, side: 'top' },
      strokeColor: '#94a3b8',
      strokeWidth: 2.2,
      dashed: false,
      createdAt: now + 5
    };
    const c3: ConnectorElement = {
      id: generateId('con'),
      type: 'connector',
      kind: 'arrow',
      x1: dec.x + dec.w,
      y1: dec.y + dec.h / 2,
      x2: end.x,
      y2: end.y + end.h / 2,
      startAnchor: { elementId: dec.id, side: 'right' },
      endAnchor: { elementId: end.id, side: 'left' },
      strokeColor: '#34d399',
      strokeWidth: 2.2,
      dashed: false,
      createdAt: now + 6
    };
    return [start, proc, dec, end, c1, c2, c3];
  }

  if (preset === 'venn-diagram') {
    const left: ShapeElement = {
      id: generateId('shp'),
      type: 'shape',
      shape: 'ellipse',
      x: Math.round(centerX - 185),
      y: Math.round(centerY - 120),
      w: 240,
      h: 240,
      strokeColor: '#38bdf8',
      fillColor: 'rgba(56, 189, 248, 0.14)',
      strokeWidth: 2.4,
      label: '',
      fontSize: 16,
      createdAt: now
    };
    const right: ShapeElement = {
      id: generateId('shp'),
      type: 'shape',
      shape: 'ellipse',
      x: Math.round(centerX - 55),
      y: Math.round(centerY - 120),
      w: 240,
      h: 240,
      strokeColor: '#f472b6',
      fillColor: 'rgba(244, 114, 182, 0.14)',
      strokeWidth: 2.4,
      label: '',
      fontSize: 16,
      createdAt: now + 1
    };
    const tA: TextElement = {
      id: generateId('txt'),
      type: 'text',
      x: Math.round(centerX - 140),
      y: Math.round(centerY - 155),
      w: 110,
      h: 34,
      text: 'Set A',
      fontSize: 18,
      color: '#38bdf8',
      createdAt: now + 2
    };
    const tB: TextElement = {
      id: generateId('txt'),
      type: 'text',
      x: Math.round(centerX + 55),
      y: Math.round(centerY - 155),
      w: 110,
      h: 34,
      text: 'Set B',
      fontSize: 18,
      color: '#f472b6',
      createdAt: now + 3
    };
    const tMid: TextElement = {
      id: generateId('txt'),
      type: 'text',
      x: Math.round(centerX - 30),
      y: Math.round(centerY - 14),
      w: 74,
      h: 34,
      text: 'A ∩ B',
      fontSize: 16,
      color: ink,
      createdAt: now + 4
    };
    return [left, right, tA, tB, tMid];
  }

  if (preset === 't-chart') {
    const x0 = Math.round(centerX - 220);
    const y0 = Math.round(centerY - 150);
    const hLine: ConnectorElement = {
      id: generateId('con'),
      type: 'connector',
      kind: 'line',
      x1: x0,
      y1: y0 + 48,
      x2: x0 + 440,
      y2: y0 + 48,
      strokeColor: '#5eead4',
      strokeWidth: 2.6,
      dashed: false,
      createdAt: now
    };
    const vLine: ConnectorElement = {
      id: generateId('con'),
      type: 'connector',
      kind: 'line',
      x1: x0 + 220,
      y1: y0,
      x2: x0 + 220,
      y2: y0 + 300,
      strokeColor: '#5eead4',
      strokeWidth: 2.6,
      dashed: false,
      createdAt: now + 1
    };
    const leftTitle: TextElement = {
      id: generateId('txt'),
      type: 'text',
      x: x0 + 24,
      y: y0 + 8,
      w: 170,
      h: 36,
      text: 'Concept A / Pros',
      fontSize: 19,
      color: '#38bdf8',
      createdAt: now + 2
    };
    const rightTitle: TextElement = {
      id: generateId('txt'),
      type: 'text',
      x: x0 + 244,
      y: y0 + 8,
      w: 180,
      h: 36,
      text: 'Concept B / Cons',
      fontSize: 19,
      color: '#fbbf24',
      createdAt: now + 3
    };
    return [hLine, vLine, leftTitle, rightTitle];
  }

  if (preset === 'unit-circle') {
    const r = 120;
    const circle: ShapeElement = {
      id: generateId('shp'),
      type: 'shape',
      shape: 'ellipse',
      x: Math.round(centerX - r),
      y: Math.round(centerY - r),
      w: r * 2,
      h: r * 2,
      strokeColor: '#38bdf8',
      fillColor: 'rgba(56, 189, 248, 0.08)',
      strokeWidth: 2.4,
      label: '',
      fontSize: 14,
      createdAt: now
    };
    const xAxis: ConnectorElement = {
      id: generateId('con'),
      type: 'connector',
      kind: 'arrow',
      x1: centerX - r - 38,
      y1: centerY,
      x2: centerX + r + 42,
      y2: centerY,
      strokeColor: '#94a3b8',
      strokeWidth: 1.8,
      dashed: false,
      createdAt: now + 1
    };
    const yAxis: ConnectorElement = {
      id: generateId('con'),
      type: 'connector',
      kind: 'arrow',
      x1: centerX,
      y1: centerY + r + 38,
      x2: centerX,
      y2: centerY - r - 42,
      strokeColor: '#94a3b8',
      strokeWidth: 1.8,
      dashed: false,
      createdAt: now + 2
    };
    const radVec: ConnectorElement = {
      id: generateId('con'),
      type: 'connector',
      kind: 'arrow',
      x1: centerX,
      y1: centerY,
      x2: Math.round(centerX + r * Math.cos(Math.PI / 4)),
      y2: Math.round(centerY - r * Math.sin(Math.PI / 4)),
      strokeColor: '#f472b6',
      strokeWidth: 2.6,
      dashed: false,
      createdAt: now + 3
    };
    const lbl: TextElement = {
      id: generateId('txt'),
      type: 'text',
      x: Math.round(centerX + r * 0.72),
      y: Math.round(centerY - r * 0.96),
      w: 165,
      h: 34,
      text: '(cos θ, sin θ)',
      fontSize: 15,
      color: '#f472b6',
      createdAt: now + 4
    };
    return [circle, xAxis, yAxis, radVec, lbl];
  }

  // coordinate-plane
  const half = 160;
  const xAx: ConnectorElement = {
    id: generateId('con'),
    type: 'connector',
    kind: 'arrow',
    x1: centerX - half,
    y1: centerY,
    x2: centerX + half,
    y2: centerY,
    strokeColor: '#5eead4',
    strokeWidth: 2.4,
    dashed: false,
    createdAt: now
  };
  const yAx: ConnectorElement = {
    id: generateId('con'),
    type: 'connector',
    kind: 'arrow',
    x1: centerX,
    y1: centerY + half,
    x2: centerX,
    y2: centerY - half,
    strokeColor: '#5eead4',
    strokeWidth: 2.4,
    dashed: false,
    createdAt: now + 1
  };
  const xLbl: TextElement = {
    id: generateId('txt'),
    type: 'text',
    x: centerX + half - 14,
    y: centerY + 6,
    w: 40,
    h: 28,
    text: 'x',
    fontSize: 16,
    color: ink,
    createdAt: now + 2
  };
  const yLbl: TextElement = {
    id: generateId('txt'),
    type: 'text',
    x: centerX + 8,
    y: centerY - half - 6,
    w: 40,
    h: 28,
    text: 'y',
    fontSize: 16,
    color: ink,
    createdAt: now + 3
  };
  const q1: TextElement = {
    id: generateId('txt'),
    type: 'text',
    x: centerX + 64,
    y: centerY - 96,
    w: 90,
    h: 30,
    text: 'Q I (+,+)',
    fontSize: 13,
    color: '#94a3b8',
    createdAt: now + 4
  };
  const q2: TextElement = {
    id: generateId('txt'),
    type: 'text',
    x: centerX - 132,
    y: centerY - 96,
    w: 90,
    h: 30,
    text: 'Q II (−,+)',
    fontSize: 13,
    color: '#94a3b8',
    createdAt: now + 5
  };
  return [xAx, yAx, xLbl, yLbl, q1, q2];
}
