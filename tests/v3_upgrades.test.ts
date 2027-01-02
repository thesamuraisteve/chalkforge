import { describe, expect, it } from 'vitest';
import {
  computeAlignmentSnap,
  reorderElementsZ,
  selectElementsInMarquee,
  snapPointToGrid,
  snapValueToGrid,
  toggleLockElements
} from '../src/core/controllability.ts';
import {
  BOARD_THEMES,
  WORKSPACE_STORAGE_KEY,
  createDefaultWorkspaceSettings,
  loadWorkspaceSettings,
  resetWorkspaceSettings,
  sanitizeWorkspaceSettings,
  saveWorkspaceSettings,
  type StorageLike
} from '../src/core/workspace.ts';
import {
  AddonRegistry,
  BUILTIN_ADDONS,
  STEM_FORMULA_STAMPS,
  createBarChartElement,
  createDataTableElement,
  createFormulaStampElement,
  createPlottedGraphFromExpression,
  createStencilElements,
  evaluateCalculatorExpression,
  parseLabelValueRows,
  parseTableRows
} from '../src/core/addons.ts';
import { filterCommands, type CommandItem } from '../src/core/commands.ts';
import { smoothStrokePoints } from '../src/engine/strokes.ts';
import { exportSlideToSvg, deserializeLesson } from '../src/engine/exporter.ts';
import { adaptColorForTheme } from '../src/engine/colors.ts';
import { THEME_PALETTES, type BoardElement, type ShapeElement, type Slide } from '../src/types.ts';

function makeBox(id: string, x: number, y: number, w = 100, h = 60, locked = false): ShapeElement {
  return {
    id,
    type: 'shape',
    shape: 'rect',
    x,
    y,
    w,
    h,
    strokeColor: '#38bdf8',
    fillColor: 'transparent',
    strokeWidth: 2,
    label: id,
    fontSize: 14,
    locked,
    createdAt: 1
  };
}

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

describe('v3 Usability & Controllability: Marquee, Lock, Z-Order, Snap & Smart Guides', () => {
  it('selects multiple intersecting elements in marquee box and supports additive Shift selection', () => {
    const items: BoardElement[] = [
      makeBox('a', 0, 0, 80, 50),
      makeBox('b', 120, 20, 80, 50),
      makeBox('c', 400, 300, 80, 50)
    ];

    const first = selectElementsInMarquee(items, { x: 10, y: 10, w: 150, h: 60 });
    expect([...first]).toEqual(['a', 'b']);

    const additive = selectElementsInMarquee(items, { x: 390, y: 290, w: 100, h: 80 }, first, true);
    expect([...additive].sort()).toEqual(['a', 'b', 'c']);
  });

  it('reorders layer Z-order step-by-step (forward/backward) and full (front/back)', () => {
    const items: BoardElement[] = [makeBox('a', 0, 0), makeBox('b', 10, 10), makeBox('c', 20, 20)];

    const fwd = reorderElementsZ(items, new Set(['a']), 'forward');
    expect(fwd.map((e) => e.id)).toEqual(['b', 'a', 'c']);

    const bwd = reorderElementsZ(fwd, new Set(['c']), 'backward');
    expect(bwd.map((e) => e.id)).toEqual(['b', 'c', 'a']);

    const front = reorderElementsZ(items, new Set(['a']), 'front');
    expect(front.map((e) => e.id)).toEqual(['b', 'c', 'a']);

    const back = reorderElementsZ(items, new Set(['c']), 'back');
    expect(back.map((e) => e.id)).toEqual(['c', 'a', 'b']);
  });

  it('toggles lock state across single and mixed-lock multi-selections', () => {
    const items: BoardElement[] = [makeBox('a', 0, 0, 80, 40, false), makeBox('b', 100, 0, 80, 40, true)];

    // Mixed selection -> locks all selected
    const lockedRes = toggleLockElements(items, new Set(['a', 'b']));
    expect(lockedRes.locked).toBe(true);
    expect(lockedRes.elements.every((e) => e.locked === true)).toBe(true);

    // All locked -> unlocks all selected
    const unlockedRes = toggleLockElements(lockedRes.elements, new Set(['a', 'b']));
    expect(unlockedRes.locked).toBe(false);
    expect(unlockedRes.elements.every((e) => e.locked === false)).toBe(true);
  });

  it('snaps coordinates to customizable grid sizes (16/24/32/48px)', () => {
    expect(snapValueToGrid(37, 16)).toBe(32);
    expect(snapValueToGrid(37, 24)).toBe(48);
    expect(snapPointToGrid({ x: 50, y: 82 }, 32)).toEqual({ x: 64, y: 96 });
    expect(snapPointToGrid({ x: 70, y: 125 }, 48)).toEqual({ x: 48, y: 144 });
  });

  it('computes smart alignment guides for nearby edges and centers and falls back to grid snap', () => {
    const moving = { x: 103, y: 204, w: 100, h: 60 };
    const others = [{ x: 100, y: 50, w: 100, h: 60 }]; // aligned left edge at x = 100

    const res = computeAlignmentSnap(moving, others, {
      threshold: 8,
      enableSmartGuides: true,
      snapToGrid: true,
      gridSize: 32
    });

    expect(res.dx).toBe(-3); // snapped to x = 100
    expect(res.guides.some((g) => g.orientation === 'vertical' && g.pos === 100)).toBe(true);
    // y had no neighbor alignment, so fell back to 32px grid (204 -> 192, dy = -12)
    expect(res.dy).toBe(-12);
  });

  it('smooths jittery strokes proportionally to smoothing intensity while preserving endpoints', () => {
    const jitter = [
      { x: 0, y: 0, t: 0 },
      { x: 10, y: 12, t: 10 },
      { x: 20, y: -10, t: 20 },
      { x: 30, y: 10, t: 30 },
      { x: 40, y: 0, t: 40 }
    ];
    const raw = smoothStrokePoints(jitter, 0);
    const smooth = smoothStrokePoints(jitter, 90);
    expect(raw[1]!.y).toBe(12);
    expect(Math.abs(smooth[1]!.y)).toBeLessThan(Math.abs(raw[1]!.y));
    expect(smooth[0]).toEqual(jitter[0]);
    expect(smooth[smooth.length - 1]).toEqual(jitter[jitter.length - 1]);
  });
});

describe('v3 Deep Workspace Customisation & 5 Classroom Board Themes', () => {
  it('defines all 5 distinct classroom themes with valid palettes and dark/light contrast adaptation', () => {
    expect(BOARD_THEMES.map((t) => t.id)).toEqual([
      'slate',
      'chalkboard',
      'classroom',
      'blueprint',
      'oled'
    ]);
    expect(THEME_PALETTES.classroom.isLight).toBe(true);
    expect(THEME_PALETTES.oled.canvasBg).toBe('#000000');
    expect(THEME_PALETTES.blueprint.isLight).toBe(false);
    expect(adaptColorForTheme('#0f172a', 'blueprint')).toBe('#f8fafc');
    expect(adaptColorForTheme('#ffffff', 'classroom')).toBe('#0f172a');
  });

  it('persists, sanitizes, and resets workspace customization settings in storage', () => {
    const store = new MemoryStorage();
    const custom = sanitizeWorkspaceSettings({
      theme: 'blueprint',
      accentColor: '#facc15',
      gridSize: 24,
      snapToGrid: true,
      strokeSmoothing: 85,
      fontStyle: 'chalk',
      showMinimap: false,
      showToolLabels: true
    });
    saveWorkspaceSettings(custom, store);
    expect(store.getItem(WORKSPACE_STORAGE_KEY)).toContain('blueprint');

    const loaded = loadWorkspaceSettings(store);
    expect(loaded.theme).toBe('blueprint');
    expect(loaded.gridSize).toBe(24);
    expect(loaded.fontStyle).toBe('chalk');
    expect(loaded.showToolLabels).toBe(true);

    const reset = resetWorkspaceSettings(store);
    expect(reset).toEqual(createDefaultWorkspaceSettings());
  });

  it('accepts all 5 themes during lesson JSON deserialization', () => {
    const payload = JSON.stringify({
      version: 1,
      title: 'Blueprint Lab',
      theme: 'blueprint',
      activeSlideId: 's1',
      slides: [{ id: 's1', title: 'S1', background: 'grid', camera: { x: 0, y: 0, zoom: 1 }, elements: [] }]
    });
    const res = deserializeLesson(payload);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.doc.theme).toBe('blueprint');
  });
});

describe('v3 Modular Classroom Add-Ons, Calculator, Charts/Tables, Stencils & Command Palette', () => {
  it('manages add-on registry enable, disable, toggle, and state export across all 6 built-in add-ons', () => {
    const reg = new AddonRegistry();
    expect(reg.list().length).toBe(BUILTIN_ADDONS.length);
    expect(reg.list().length).toBe(6);
    expect(reg.isEnabled('scientific-calculator')).toBe(true);

    reg.disable('classroom-timer');
    expect(reg.isEnabled('classroom-timer')).toBe(false);
    expect(reg.getEnabled().some((a) => a.id === 'classroom-timer')).toBe(false);

    expect(reg.toggle('classroom-timer')).toBe(true);
    expect(reg.exportState()['classroom-timer']).toBe(true);
  });

  it('evaluates scientific calculator expressions in RAD and DEG modes and creates plottable graphs', () => {
    const rad = evaluateCalculatorExpression('sin(pi / 2) + sqrt(16) + log(100) + 2^3', {
      angleMode: 'rad'
    });
    expect(rad.ok).toBe(true);
    if (rad.ok) expect(rad.value).toBeCloseTo(1 + 4 + 2 + 8, 8);

    const deg = evaluateCalculatorExpression('sin(30) + cos(60)', { angleMode: 'deg' });
    expect(deg.ok).toBe(true);
    if (deg.ok) expect(deg.value).toBeCloseTo(1, 6);

    const withAns = evaluateCalculatorExpression('ans * 3', { ans: 7 });
    expect(withAns.ok).toBe(true);
    if (withAns.ok) expect(withAns.value).toBe(21);

    // Variable x expression returns helpful plot hint
    const plotHint = evaluateCalculatorExpression('sin(x) + 0.5*x');
    expect(plotHint.ok).toBe(false);
    if (!plotHint.ok) expect(plotHint.error).toContain('Plot on Board');

    const graph = createPlottedGraphFromExpression('cos(2*x)', 400, 300);
    expect(graph.type).toBe('graph');
    expect(graph.functions[0]!.expression).toBe('cos(2*x)');
  });

  it('parses CSV rows into editable Bar Chart and Data Table elements and exports them to SVG', () => {
    const raw = 'Physics, 88\nCalculus, 94\nChemistry, 79';
    const items = parseLabelValueRows(raw);
    expect(items.length).toBe(3);
    expect(items[1]!.value).toBe(94);

    const tblParsed = parseTableRows('Name, Score, Grade\nAda, 98, A\nAlan, 95, A');
    expect(tblParsed.headers).toEqual(['Name', 'Score', 'Grade']);
    expect(tblParsed.rows.length).toBe(2);

    const chart = createBarChartElement('STEM Averages', raw, 300, 200);
    const table = createDataTableElement('Grades', 'Name, Score\nAda, 98', 300, 500);
    const code = createStencilElements('code-python', 700, 200, 'slate')[0]!;

    const slide: Slide = {
      id: 's_v3',
      title: 'v3 Export Test',
      background: 'grid',
      camera: { x: 0, y: 0, zoom: 1 },
      elements: [chart, table, code],
      createdAt: 1
    };
    const svg = exportSlideToSvg(slide, 'slate');
    expect(svg).toContain('STEM Averages');
    expect(svg).toContain('Grades');
    expect(svg).toContain('binary_search.py');
  });

  it('generates STEM formula stamps and connected algorithm/lesson stencils cleanly', () => {
    expect(STEM_FORMULA_STAMPS.length).toBeGreaterThanOrEqual(20);
    const formula = createFormulaStampElement(STEM_FORMULA_STAMPS[0]!, 300, 200, 'chalkboard');
    expect(formula.type).toBe('formula');
    expect(formula.source.length).toBeGreaterThan(5);

    const tree = createStencilElements('binary-tree', 400, 300, 'chalkboard');
    expect(tree.filter((e) => e.type === 'shape').length).toBe(5);
    expect(tree.filter((e) => e.type === 'connector').length).toBe(4);

    const venn = createStencilElements('venn-diagram', 400, 300, 'classroom');
    expect(venn.filter((e) => e.type === 'shape').length).toBe(2);
    expect(venn.filter((e) => e.type === 'text').length).toBe(3);
  });

  it('fuzzy-matches and ranks Command Palette queries accurately', () => {
    const cmds: CommandItem[] = [
      { id: '1', title: 'Theme: Engineering Blueprint', category: 'Theme', run: () => {} },
      { id: '2', title: 'Enter Zen / Presenter Mode', category: 'View', shortcut: 'F', run: () => {} },
      { id: '3', title: 'Launch Scientific & Graphing Calculator', category: 'Add-On', run: () => {} },
      { id: '4', title: 'Insert Binary Tree Nodes', category: 'Template', run: () => {} }
    ];

    const blue = filterCommands(cmds, 'blue');
    expect(blue[0]?.id).toBe('1');

    const zen = filterCommands(cmds, 'zen');
    expect(zen[0]?.id).toBe('2');

    const calc = filterCommands(cmds, 'calc');
    expect(calc[0]?.id).toBe('3');

    const none = filterCommands(cmds, 'zzzzzz');
    expect(none.length).toBe(0);
  });
});
