import {
  THEME_PALETTES,
  generateId,
  type AddonId,
  type AlignmentGuide,
  type BackgroundPattern,
  type BoardElement,
  type Bounds,
  type ChartElement,
  type CodeElement,
  type ConnectorElement,
  type FormulaElement,
  type GeometryOverlayState,
  type GraphElement,
  type LaserPoint,
  type LessonDocument,
  type Point,
  type ResizeHandle,
  type ShapeElement,
  type Slide,
  type StickyElement,
  type StrokeElement,
  type TableElement,
  type TextElement,
  type ThemeMode,
  type ToolType,
  type WorkspaceSettings
} from '../types.ts';
import {
  computeFitCamera,
  findNearestAnchor,
  getElementBounds,
  getSelectionBounds,
  hitTestElement,
  hitTestResizeHandle,
  resizeElementWithHandle,
  screenToWorld,
  snapPointToRuler,
  syncAttachedConnectors,
  translateElement,
  worldToScreen,
  zoomAtPoint,
  type AnchorPoint
} from '../engine/geometry.ts';
import { adaptColorForTheme } from '../engine/colors.ts';
import { filterPoints } from '../engine/strokes.ts';
import { HistoryStack } from '../engine/history.ts';
import { getGraphPlotArea, renderBoard } from '../engine/renderer.ts';
import { deserializeLesson, exportSlideToSvg, serializeLesson } from '../engine/exporter.ts';
import { createBlankSlide, createSampleLesson } from '../data/sampleLesson.ts';
import { parseExpression } from '../math/parser.ts';
import {
  BOARD_THEMES,
  applyWorkspaceSettingsToDocument,
  loadWorkspaceSettings,
  resetWorkspaceSettings,
  saveWorkspaceSettings
} from '../core/workspace.ts';
import {
  computeAlignmentSnap,
  reorderElementsZ,
  selectElementsInMarquee,
  snapPointToGrid,
  toggleLockElements,
  type ZOrderAction
} from '../core/controllability.ts';
import {
  AddonRegistry,
  STENCIL_PRESETS,
  createBarChartElement,
  createDataTableElement,
  createFormulaStampElement,
  createPlottedGraphFromExpression,
  createStencilElements,
  parseLabelValueRows,
  parseTableRows,
  type FormulaStamp,
  type StencilPresetId
} from '../core/addons.ts';
import type { CommandItem } from '../core/commands.ts';
import { MinimapNavigator } from '../ui/minimap.ts';
import { CommandPaletteModal } from '../ui/commandPalette.ts';
import { CustomizeModal } from '../ui/customizeModal.ts';
import { AddonsDrawer } from '../ui/addonsDrawer.ts';
import { FloatingWidgetsManager } from '../ui/floatingWidgets.ts';

const STORAGE_KEY = 'chalkforge.lesson.v1';

const INK_SWATCHES = [
  '#f8fafc',
  '#0f172a',
  '#5eead4',
  '#38bdf8',
  '#a78bfa',
  '#f472b6',
  '#fbbf24',
  '#a3e635',
  '#f87171',
  '#fb923c'
];

const STICKY_COLORS = [
  { bg: '#fef08a', fg: '#1e293b', label: 'Yellow' },
  { bg: '#bbf7d0', fg: '#14532d', label: 'Mint' },
  { bg: '#bfdbfe', fg: '#1e3a8a', label: 'Sky' },
  { bg: '#fbcfe8', fg: '#831843', label: 'Rose' },
  { bg: '#ddd6fe', fg: '#4c1d95', label: 'Lavender' }
];

const GRAPH_COLORS = ['#38bdf8', '#f472b6', '#a3e635', '#fbbf24', '#c084fc', '#fb7185'];

interface ToolMeta {
  id: ToolType;
  label: string;
  shortLabel: string;
  key: string;
  icon: string;
  dividerAfter?: boolean;
}

const TOOLS: ToolMeta[] = [
  {
    id: 'select',
    label: 'Select & Move',
    shortLabel: 'Select',
    key: 'V',
    icon: '<path d="M5 3l14 9-6 1.5L10.5 20 5 3z"/>'
  },
  {
    id: 'pen',
    label: 'Smooth Pen',
    shortLabel: 'Pen',
    key: 'P',
    icon: '<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/>'
  },
  {
    id: 'highlighter',
    label: 'Highlighter',
    shortLabel: 'Marker',
    key: 'H',
    icon: '<path d="M9 11l-6 6v3h9l3-3"/><path d="M22 12l-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'
  },
  {
    id: 'eraser',
    label: 'Stroke Eraser',
    shortLabel: 'Eraser',
    key: 'E',
    icon: '<path d="M7 21h10"/><path d="M5.5 13.5L14 5a2.1 2.1 0 0 1 3 0l2.5 2.5a2.1 2.1 0 0 1 0 3L11 19H7l-1.5-1.5a2.1 2.1 0 0 1 0-4z"/>',
    dividerAfter: true
  },
  {
    id: 'rect',
    label: 'Rectangle',
    shortLabel: 'Rect',
    key: 'R',
    icon: '<rect x="3" y="5" width="18" height="14" rx="2"/>'
  },
  {
    id: 'ellipse',
    label: 'Circle / Ellipse',
    shortLabel: 'Circle',
    key: 'O',
    icon: '<ellipse cx="12" cy="12" rx="9" ry="7"/>'
  },
  {
    id: 'diamond',
    label: 'Decision Diamond',
    shortLabel: 'Diamond',
    key: 'D',
    icon: '<polygon points="12 3 21 12 12 21 3 12"/>'
  },
  {
    id: 'line',
    label: 'Line',
    shortLabel: 'Line',
    key: 'I',
    icon: '<line x1="4" y1="20" x2="20" y2="4"/>'
  },
  {
    id: 'arrow',
    label: 'Smart Arrow',
    shortLabel: 'Arrow',
    key: 'A',
    icon: '<line x1="5" y1="19" x2="19" y2="5"/><polyline points="10 5 19 5 19 14"/>',
    dividerAfter: true
  },
  {
    id: 'text',
    label: 'Text Label',
    shortLabel: 'Text',
    key: 'T',
    icon: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/>'
  },
  {
    id: 'sticky',
    label: 'Sticky Note',
    shortLabel: 'Sticky',
    key: 'S',
    icon: '<path d="M15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9l7-7V5a2 2 0 0 0-2-2z"/><polyline points="14 21 14 14 21 14"/>'
  },
  {
    id: 'graph',
    label: 'Math Function Grapher',
    shortLabel: 'Graph',
    key: 'M',
    icon: '<line x1="3" y1="19" x2="21" y2="19"/><line x1="5" y1="3" x2="5" y2="21"/><path d="M6 16c2-9 5-9 7 0s5 3 7-7"/>'
  },
  {
    id: 'formula',
    label: 'Formula Card',
    shortLabel: 'Formula',
    key: 'N',
    icon: '<path d="M18 4H6l6 8-6 8h12"/>',
    dividerAfter: true
  },
  {
    id: 'laser',
    label: 'Laser Pointer',
    shortLabel: 'Laser',
    key: 'Q',
    icon: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/>'
  }
];

type PointerMode =
  | { kind: 'idle' }
  | { kind: 'pan'; startScreen: Point; startCamera: { x: number; y: number } }
  | { kind: 'draw-stroke'; stroke: StrokeElement }
  | { kind: 'erase'; erasedAny: boolean }
  | { kind: 'draw-shape'; origin: Point; element: ShapeElement }
  | { kind: 'draw-connector'; element: ConnectorElement }
  | { kind: 'drag-elements'; startWorld: Point; snapshots: Map<string, BoardElement>; moved: boolean }
  | { kind: 'resize'; elementId: string; handle: ResizeHandle; original: BoardElement }
  | { kind: 'marquee'; origin: Point; current: Point; additive: boolean; initialSelected: Set<string> }
  | { kind: 'laser' }
  | { kind: 'drag-ruler'; offsetX: number; offsetY: number }
  | { kind: 'rotate-ruler' }
  | { kind: 'drag-protractor'; offsetX: number; offsetY: number }
  | { kind: 'rotate-protractor' };

export class ChalkForgeApp {
  private doc: LessonDocument;
  private history: HistoryStack<LessonDocument>;
  private settings: WorkspaceSettings;
  private addonRegistry: AddonRegistry;
  private activeTool: ToolType = 'select';
  private strokeColor = '#f8fafc';
  private fillColor = 'transparent';
  private strokeWidth = 3.2;
  private fontSize = 20;
  private stickyColorIdx = 0;

  private selectedIds = new Set<string>();
  private hoveredId: string | null = null;
  private clipboard: BoardElement[] = [];
  private draftElement: BoardElement | null = null;
  private activeAnchor: AnchorPoint | null = null;
  private alignmentGuides: AlignmentGuide[] = [];
  private pointerMode: PointerMode = { kind: 'idle' };
  private spacePressed = false;
  private zenMode = false;
  private laserTrail: LaserPoint[] = [];

  private geometry: GeometryOverlayState = {
    ruler: { visible: false, x: 180, y: 240, angle: 0, length: 420 },
    protractor: { visible: false, x: 360, y: 310, angle: 0, radius: 150 }
  };

  // Playback state
  private playbackStep: number | null = null; // null = live editing (all visible)
  private playbackPlaying = false;
  private playbackTimer: number | null = null;
  private playbackSpeedMs = 650;

  // UI Refs
  private stageEl!: HTMLElement;
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private inspectorEl!: HTMLElement;
  private toolbarEl!: HTMLElement;
  private slidesBarEl!: HTMLDivElement;
  private playbackBarEl!: HTMLDivElement;
  private zoomLabelEl!: HTMLSpanElement;
  private titleInputEl!: HTMLInputElement;
  private undoBtn!: HTMLButtonElement;
  private redoBtn!: HTMLButtonElement;
  private bgSelectEl!: HTMLSelectElement;
  private snapBtn!: HTMLButtonElement;
  private addonsBtn!: HTMLButtonElement;
  private zenBtn!: HTMLButtonElement;
  private zenPillEl!: HTMLDivElement;
  private rulerBtn!: HTMLButtonElement;
  private protractorBtn!: HTMLButtonElement;
  private toastEl!: HTMLDivElement;
  private exportMenuEl!: HTMLDivElement;
  private shortcutsModalEl: HTMLDivElement | null = null;
  private inlineEditor: HTMLTextAreaElement | null = null;
  private editingElementId: string | null = null;
  private stageResizeObserver: ResizeObserver | null = null;

  // Modular v3 UI Controllers
  private minimap!: MinimapNavigator;
  private commandPalette!: CommandPaletteModal;
  private customizeModal!: CustomizeModal;
  private addonsDrawer!: AddonsDrawer;
  private widgets!: FloatingWidgetsManager;

  private dpr = 1;
  private width = 960;
  private height = 600;
  private rafId = 0;
  private dirty = true;
  private saveTimeout: number | null = null;
  private toastTimeout: number | null = null;

  constructor(private readonly root: HTMLElement) {
    this.settings = loadWorkspaceSettings();
    this.addonRegistry = new AddonRegistry(this.settings.enabledAddons);
    this.doc = this.loadInitialDocument();
    this.doc.theme = this.settings.theme;
    this.history = new HistoryStack(this.doc, 100);
    this.strokeColor = THEME_PALETTES[this.settings.theme].defaultInk;
  }

  private loadInitialDocument(): LessonDocument {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const res = deserializeLesson(saved);
        if (res.ok) return res.doc;
      }
    } catch {
      // ignore storage errors in restricted environments
    }
    return createSampleLesson();
  }

  private get activeSlide(): Slide {
    return this.doc.slides.find((s) => s.id === this.doc.activeSlideId) ?? this.doc.slides[0]!;
  }

  init(): void {
    applyWorkspaceSettingsToDocument(this.settings);
    this.buildShell();
    this.applyChromeSettings();
    this.resizeCanvas();
    this.fitSlideToViewport();
    this.bindEvents();
    this.syncAllUi();
    this.startLoop();
  }

  private buildShell(): void {
    this.root.innerHTML = '';

    // 1. Top studio header bar
    const topbar = document.createElement('header');
    topbar.className = 'cf-topbar';

    const leftGroup = document.createElement('div');
    leftGroup.className = 'cf-topbar-group cf-topbar-left';

    const brand = document.createElement('div');
    brand.className = 'cf-brand';
    brand.innerHTML = `<div class="cf-brand-logo">CF</div>`;
    this.titleInputEl = document.createElement('input');
    this.titleInputEl.className = 'cf-lesson-title';
    this.titleInputEl.value = this.doc.title;
    this.titleInputEl.title = 'Lesson Title';
    this.titleInputEl.addEventListener('change', () => {
      this.doc.title = this.titleInputEl.value.trim() || 'Untitled Lesson';
      this.scheduleSave();
    });
    brand.appendChild(this.titleInputEl);
    leftGroup.appendChild(brand);

    this.undoBtn = this.makeButton('↶', 'Undo (Ctrl+Z)', () => this.undo());
    this.redoBtn = this.makeButton('↷', 'Redo (Ctrl+Y)', () => this.redo());
    leftGroup.appendChild(this.undoBtn);
    leftGroup.appendChild(this.redoBtn);
    leftGroup.appendChild(this.makeSep());

    this.bgSelectEl = document.createElement('select');
    this.bgSelectEl.className = 'cf-select cf-bg-select';
    this.bgSelectEl.title = 'Board Background Pattern';
    const bgOpts: [BackgroundPattern, string][] = [
      ['dots', 'Dot Grid'],
      ['grid', 'Graph Paper'],
      ['ruled', 'Ruled Lined'],
      ['isometric', 'Isometric'],
      ['blank', 'Blank Board']
    ];
    for (const [val, text] of bgOpts) {
      const o = document.createElement('option');
      o.value = val;
      o.textContent = text;
      this.bgSelectEl.appendChild(o);
    }
    this.bgSelectEl.addEventListener('change', () => {
      this.activeSlide.background = this.bgSelectEl.value as BackgroundPattern;
      this.commitHistory();
      this.markDirty();
    });
    leftGroup.appendChild(this.bgSelectEl);

    this.snapBtn = this.makeButton('⊞ Snap', 'Toggle Snap-to-Grid (G)', () =>
      this.toggleSnapToGrid()
    );
    leftGroup.appendChild(this.snapBtn);

    // Right group: Command Palette + Add-Ons + Customize + Zen + Geometry + Export + Help
    const rightGroup = document.createElement('div');
    rightGroup.className = 'cf-topbar-group cf-topbar-right';

    const cmdBtn = this.makeButton('⌘K', 'Command Palette (Ctrl+K)', () => this.openCommandPalette());
    cmdBtn.classList.add('cf-cmd-trigger');
    rightGroup.appendChild(cmdBtn);

    this.addonsBtn = this.makeButton('🧩 Add-Ons', 'Modular Classroom Add-Ons & Widgets', () => {
      this.addonsDrawer.toggle();
      this.addonsBtn.classList.toggle('active', this.addonsDrawer.isOpen);
    });
    rightGroup.appendChild(this.addonsBtn);

    const custBtn = this.makeButton('⚙ Customize', 'Workspace Themes & Settings', () =>
      this.customizeModal.open()
    );
    rightGroup.appendChild(custBtn);

    this.zenBtn = this.makeButton('⛶ Zen', 'Zen / Presenter Mode (F)', () => this.toggleZenMode());
    rightGroup.appendChild(this.zenBtn);
    rightGroup.appendChild(this.makeSep());

    this.rulerBtn = this.makeButton('📏', 'Toggle Interactive Ruler (1)', () => {
      this.geometry.ruler.visible = !this.geometry.ruler.visible;
      if (this.geometry.ruler.visible) {
        this.spawnRulerInClearArea();
      }
      this.syncTopControls();
      this.markDirty();
    });
    this.protractorBtn = this.makeButton('📐', 'Toggle Interactive Protractor (2)', () => {
      this.geometry.protractor.visible = !this.geometry.protractor.visible;
      if (this.geometry.protractor.visible) {
        this.spawnProtractorInClearArea();
      }
      this.syncTopControls();
      this.markDirty();
    });
    rightGroup.appendChild(this.rulerBtn);
    rightGroup.appendChild(this.protractorBtn);
    rightGroup.appendChild(this.makeSep());

    // Export / File dropdown
    const exportWrap = document.createElement('div');
    exportWrap.className = 'cf-dropdown';
    const exportTrigger = this.makeButton('⬇ Export', 'Export PNG, SVG, JSON, or Demo Lesson', () => {
      const open = this.exportMenuEl.style.display === 'flex';
      this.exportMenuEl.style.display = open ? 'none' : 'flex';
    });
    exportTrigger.classList.add('cf-btn-primary');
    exportWrap.appendChild(exportTrigger);

    this.exportMenuEl = document.createElement('div');
    this.exportMenuEl.className = 'cf-dropdown-menu';
    this.exportMenuEl.style.display = 'none';
    this.exportMenuEl.appendChild(
      this.makeButton('🖼 Export Slide PNG (2x)', '', () => {
        this.exportMenuEl.style.display = 'none';
        this.exportPng();
      })
    );
    this.exportMenuEl.appendChild(
      this.makeButton('✒ Export Crisp Vector SVG', '', () => {
        this.exportMenuEl.style.display = 'none';
        this.exportSvg();
      })
    );
    this.exportMenuEl.appendChild(
      this.makeButton('💾 Save Lesson (.json)', '', () => {
        this.exportMenuEl.style.display = 'none';
        this.exportJson();
      })
    );
    this.exportMenuEl.appendChild(
      this.makeButton('📂 Import Lesson (.json)', '', () => {
        this.exportMenuEl.style.display = 'none';
        this.importJson();
      })
    );
    this.exportMenuEl.appendChild(
      this.makeButton('✨ Load Sample Lesson', '', () => {
        this.exportMenuEl.style.display = 'none';
        this.loadSampleLesson();
      })
    );
    const menuDiv = document.createElement('div');
    menuDiv.className = 'cf-dropdown-divider';
    this.exportMenuEl.appendChild(menuDiv);
    const clearSlideBtn = this.makeButton('🗑 Clear Current Slide', '', () => {
      this.exportMenuEl.style.display = 'none';
      this.clearCurrentSlide();
    });
    clearSlideBtn.classList.add('cf-btn-danger');
    this.exportMenuEl.appendChild(clearSlideBtn);
    exportWrap.appendChild(this.exportMenuEl);
    rightGroup.appendChild(exportWrap);

    const helpBtn = this.makeButton('?', 'Keyboard Shortcuts (?)', () => this.toggleShortcutsModal());
    rightGroup.appendChild(helpBtn);

    topbar.appendChild(leftGroup);
    topbar.appendChild(rightGroup);
    this.root.appendChild(topbar);

    // 2. Left Docked Tool Rail
    this.toolbarEl = document.createElement('aside');
    this.toolbarEl.className = 'cf-toolbar';
    this.renderToolbar();
    this.root.appendChild(this.toolbarEl);

    // 3. Dedicated Bounded Canvas Stage (contains canvas, minimap, floating widgets, zen pill, inline editor, toast)
    this.stageEl = document.createElement('main');
    this.stageEl.className = 'cf-stage';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cf-canvas';
    this.canvas.dataset.cursor = 'default';
    this.stageEl.appendChild(this.canvas);

    // Floating Zen Mode Restore Pill
    this.zenPillEl = document.createElement('div');
    this.zenPillEl.className = 'cf-zen-pill cf-panel';
    this.zenPillEl.appendChild(this.makeButton('✏ Pen', 'Smooth Pen (P)', () => this.setTool('pen')));
    this.zenPillEl.appendChild(this.makeButton('🔴 Laser', 'Laser Pointer (Q)', () => this.setTool('laser')));
    this.zenPillEl.appendChild(this.makeButton('↶', 'Undo (Ctrl+Z)', () => this.undo()));
    this.zenPillEl.appendChild(this.makeButton('◀', 'Previous Slide', () => this.stepSlide(-1)));
    this.zenPillEl.appendChild(this.makeButton('▶', 'Next Slide', () => this.stepSlide(1)));
    const exitZenBtn = this.makeButton('✕ Exit Zen (F)', 'Restore Studio Chrome (F)', () =>
      this.toggleZenMode(false)
    );
    exitZenBtn.classList.add('cf-btn-primary');
    this.zenPillEl.appendChild(exitZenBtn);
    this.stageEl.appendChild(this.zenPillEl);

    // Collapsible Bottom-Right Minimap Navigator
    this.minimap = new MinimapNavigator((wx, wy) => {
      const cam = this.activeSlide.camera;
      cam.x = this.width / 2 - wx * cam.zoom;
      cam.y = this.height / 2 - wy * cam.zoom;
      this.markDirty();
    });
    this.stageEl.appendChild(this.minimap.el);

    // Modular v3 Controllers
    this.commandPalette = new CommandPaletteModal(this.root);
    this.customizeModal = new CustomizeModal(this.root, {
      getSettings: () => this.settings,
      onUpdate: (patch) => this.updateWorkspaceSettings(patch),
      onResetDefaults: () => this.handleResetWorkspaceDefaults()
    });
    this.widgets = new FloatingWidgetsManager(this.stageEl, {
      onPlotExpression: (expr) => this.plotExpressionFromCalculator(expr),
      onStampPollChart: (q, counts) => this.stampPollChartToBoard(q, counts),
      onToast: (msg) => this.showToast(msg)
    });
    this.addonsDrawer = new AddonsDrawer(this.stageEl, {
      registry: this.addonRegistry,
      onToggleAddon: (id, enabled) => this.handleToggleAddon(id, enabled),
      onLaunchWidget: (id) => {
        this.widgets.toggleWidget(id);
        this.showToast(`Launched ${this.addonRegistry.get(id)?.shortName ?? 'Widget'}`);
      },
      onStampFormula: (stamp) => this.stampFormulaToBoard(stamp),
      onStampChart: (title, rows) => this.stampChartToBoard(title, rows),
      onStampTable: (title, rows) => this.stampTableToBoard(title, rows),
      onStampStencil: (preset) => this.stampStencilToBoard(preset)
    });

    this.toastEl = document.createElement('div');
    this.toastEl.className = 'cf-toast';
    this.stageEl.appendChild(this.toastEl);

    this.root.appendChild(this.stageEl);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('2D Canvas context unavailable');
    this.ctx = ctx;

    // 4. Right Docked Property Inspector
    this.inspectorEl = document.createElement('aside');
    this.inspectorEl.className = 'cf-inspector';
    this.root.appendChild(this.inspectorEl);

    // 5. Bottom Docked Bar (Slides + Playback + Zoom)
    const bottombar = document.createElement('footer');
    bottombar.className = 'cf-bottombar';

    this.slidesBarEl = document.createElement('div');
    this.slidesBarEl.className = 'cf-slides-bar';

    const bottomRight = document.createElement('div');
    bottomRight.className = 'cf-bottom-right';

    this.playbackBarEl = document.createElement('div');
    this.playbackBarEl.className = 'cf-playback-bar';

    const zoomBar = document.createElement('div');
    zoomBar.className = 'cf-zoom-bar';
    zoomBar.appendChild(this.makeButton('−', 'Zoom Out (-)', () => this.stepZoom(1 / 1.18)));
    this.zoomLabelEl = document.createElement('span');
    this.zoomLabelEl.style.minWidth = '46px';
    this.zoomLabelEl.style.textAlign = 'center';
    this.zoomLabelEl.style.fontSize = '12px';
    this.zoomLabelEl.style.fontFamily = 'var(--cf-mono)';
    this.zoomLabelEl.style.cursor = 'pointer';
    this.zoomLabelEl.title = 'Click to reset to 100%';
    this.zoomLabelEl.addEventListener('click', () => this.resetView());
    zoomBar.appendChild(this.zoomLabelEl);
    zoomBar.appendChild(this.makeButton('+', 'Zoom In (+)', () => this.stepZoom(1.18)));
    zoomBar.appendChild(this.makeButton('Fit', 'Fit All Elements (0)', () => this.fitSlideToViewport()));

    bottomRight.appendChild(this.playbackBarEl);
    bottomRight.appendChild(zoomBar);

    bottombar.appendChild(this.slidesBarEl);
    bottombar.appendChild(bottomRight);
    this.root.appendChild(bottombar);
  }

  private spawnRulerInClearArea(): void {
    const cam = this.activeSlide.camera;
    const desiredScreenLen = Math.min(340, Math.max(210, this.width * 0.34));
    this.geometry.ruler.length = Math.round(desiredScreenLen / cam.zoom);
    this.geometry.ruler.angle = 0;
    const pos = screenToWorld(this.width * 0.05, this.height * 0.82, cam);
    this.geometry.ruler.x = pos.x;
    this.geometry.ruler.y = pos.y;
  }

  private spawnProtractorInClearArea(): void {
    const cam = this.activeSlide.camera;
    const desiredScreenRadius = Math.min(130, Math.max(88, this.width * 0.135));
    this.geometry.protractor.radius = Math.round(desiredScreenRadius / cam.zoom);
    this.geometry.protractor.angle = 0;
    // Lower-right clear area: semicircle extends upward by radius, so y = 0.89 * H keeps it cleanly inside the stage
    const pos = screenToWorld(this.width * 0.78, this.height * 0.89, cam);
    this.geometry.protractor.x = pos.x;
    this.geometry.protractor.y = pos.y;
  }

  private makeButton(label: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cf-btn';
    btn.textContent = label;
    if (title) btn.title = title;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private makeSep(): HTMLDivElement {
    const sep = document.createElement('div');
    sep.className = 'cf-sep';
    return sep;
  }

  private renderToolbar(): void {
    this.toolbarEl.innerHTML = '';
    for (const tool of TOOLS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cf-tool-btn${this.activeTool === tool.id ? ' active' : ''}`;
      btn.title = `${tool.label} (${tool.key})`;
      btn.innerHTML = this.settings.showToolLabels
        ? `<svg viewBox="0 0 24 24">${tool.icon}</svg><span class="cf-tool-lbl">${tool.shortLabel}</span><span class="cf-tool-key">${tool.key}</span>`
        : `<svg viewBox="0 0 24 24">${tool.icon}</svg><span class="cf-tool-key">${tool.key}</span>`;
      btn.addEventListener('click', () => this.setTool(tool.id));
      this.toolbarEl.appendChild(btn);

      if (tool.dividerAfter) {
        const div = document.createElement('div');
        div.className = 'cf-tool-divider';
        this.toolbarEl.appendChild(div);
      }
    }
  }

  private renderSlidesBar(): void {
    this.slidesBarEl.innerHTML = '';

    const scrollWrap = document.createElement('div');
    scrollWrap.className = 'cf-slides-scroll';

    this.doc.slides.forEach((slide, idx) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = `cf-slide-pill${slide.id === this.activeSlide.id ? ' active' : ''}`;
      const cleanTitle = slide.title.replace(/^\d+\.\s*/, '');
      pill.textContent = `${idx + 1}. ${cleanTitle}`;
      pill.title = `${slide.title} (${slide.elements.length} items) — double-click to rename`;
      pill.addEventListener('click', () => this.switchSlide(slide.id));
      pill.addEventListener('dblclick', () => {
        const renamed = window.prompt('Rename slide:', slide.title);
        if (renamed && renamed.trim()) {
          slide.title = renamed.trim();
          this.commitHistory();
          this.renderSlidesBar();
        }
      });
      scrollWrap.appendChild(pill);
    });

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'cf-slides-actions';

    const addBtn = this.makeButton('+ Slide', 'Add New Blank Slide', () => this.addSlide());
    const dupBtn = this.makeButton('⧉', 'Duplicate Current Slide', () => this.duplicateSlide());
    const leftBtn = this.makeButton('◀', 'Move Slide Left', () => this.reorderSlide(-1));
    const rightBtn = this.makeButton('▶', 'Move Slide Right', () => this.reorderSlide(1));
    const delBtn = this.makeButton('×', 'Delete Current Slide', () => this.deleteSlide());
    delBtn.classList.add('cf-btn-danger');
    delBtn.disabled = this.doc.slides.length <= 1;

    actionsWrap.appendChild(addBtn);
    actionsWrap.appendChild(dupBtn);
    actionsWrap.appendChild(leftBtn);
    actionsWrap.appendChild(rightBtn);
    actionsWrap.appendChild(delBtn);

    this.slidesBarEl.appendChild(scrollWrap);
    this.slidesBarEl.appendChild(actionsWrap);
  }

  private renderPlaybackBar(): void {
    const total = this.activeSlide.elements.length;
    const current = this.playbackStep === null ? total : Math.min(total, this.playbackStep);
    this.playbackBarEl.innerHTML = '';

    const prevBtn = this.makeButton('⏮', 'Step Back ([)', () => this.stepPlayback(-1));
    prevBtn.disabled = total === 0 || current <= 0;
    this.playbackBarEl.appendChild(prevBtn);

    const playBtn = this.makeButton(
      this.playbackPlaying ? '⏸' : '▶',
      'Step-by-Step Lesson Playback',
      () => this.togglePlayback()
    );
    playBtn.disabled = total === 0;
    this.playbackBarEl.appendChild(playBtn);

    const nextBtn = this.makeButton('⏭', 'Step Forward (])', () => this.stepPlayback(1));
    nextBtn.disabled = total === 0 || current >= total;
    this.playbackBarEl.appendChild(nextBtn);

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'cf-range';
    slider.style.width = '104px';
    slider.min = '0';
    slider.max = String(total);
    slider.value = String(current);
    slider.title = 'Scrub stroke & diagram creation order';
    slider.disabled = total === 0;
    slider.addEventListener('input', () => {
      this.stopPlaybackTimer();
      const val = Number(slider.value);
      this.playbackStep = val >= total ? null : val;
      this.markDirty();
      stepLabel.textContent = `${val}/${total}`;
    });
    this.playbackBarEl.appendChild(slider);

    const stepLabel = document.createElement('span');
    stepLabel.className = 'cf-mono';
    stepLabel.style.fontSize = '11.5px';
    stepLabel.style.minWidth = '38px';
    stepLabel.style.color = 'var(--cf-muted)';
    stepLabel.textContent = `${current}/${total}`;
    this.playbackBarEl.appendChild(stepLabel);

    const speedLabel = this.playbackSpeedMs === 1100 ? '0.5x' : this.playbackSpeedMs === 320 ? '2x' : '1x';
    const speedBtn = this.makeButton(speedLabel, 'Cycle Playback Speed', () => {
      this.playbackSpeedMs =
        this.playbackSpeedMs === 650 ? 320 : this.playbackSpeedMs === 320 ? 1100 : 650;
      if (this.playbackPlaying) {
        this.stopPlaybackTimer();
        this.togglePlayback();
      } else {
        this.renderPlaybackBar();
      }
    });
    speedBtn.style.padding = '4px 6px';
    speedBtn.style.fontSize = '11px';
    this.playbackBarEl.appendChild(speedBtn);

    if (this.playbackStep !== null) {
      const liveBtn = this.makeButton('Live', 'Exit Playback & Show All', () => {
        this.stopPlaybackTimer();
        this.playbackStep = null;
        this.renderPlaybackBar();
        this.markDirty();
      });
      liveBtn.classList.add('active');
      this.playbackBarEl.appendChild(liveBtn);
    }
  }

  private renderInspector(): void {
    this.inspectorEl.innerHTML = '';
    const selected = this.activeSlide.elements.filter((e) => this.selectedIds.has(e.id));

    if (selected.length === 1) {
      const el = selected[0]!;
      this.renderElementInspector(el);
      return;
    }

    if (selected.length > 1) {
      const lockedCount = selected.filter((e) => e.locked).length;
      const allLocked = lockedCount === selected.length;

      const sec = document.createElement('div');
      sec.className = 'cf-inspector-section';
      sec.innerHTML = `<div class="cf-label"><span>Group Selection</span><span>${selected.length} items</span></div>`;

      const lockBtn = this.makeButton(
        allLocked ? '🔓 Unlock All (L)' : '🔒 Lock Selected (L)',
        'Prevent accidental drag/delete (L)',
        () => this.toggleSelectionLock()
      );
      if (allLocked) lockBtn.classList.add('active');
      sec.appendChild(lockBtn);

      const zRow1 = document.createElement('div');
      zRow1.className = 'cf-btn-row-equal';
      zRow1.appendChild(
        this.makeButton('‹ Backward [', 'Send Backward ([)', () => this.reorderSelectedZ('backward'))
      );
      zRow1.appendChild(
        this.makeButton('› Forward ]', 'Bring Forward (])', () => this.reorderSelectedZ('forward'))
      );
      sec.appendChild(zRow1);

      const zRow2 = document.createElement('div');
      zRow2.className = 'cf-btn-row-equal';
      zRow2.appendChild(
        this.makeButton('↓ Back', 'Send to Back (Shift+[)', () => this.reorderSelectedZ('back'))
      );
      zRow2.appendChild(
        this.makeButton('↑ Front', 'Bring to Front (Shift+])', () => this.reorderSelectedZ('front'))
      );
      sec.appendChild(zRow2);

      const row = document.createElement('div');
      row.className = 'cf-btn-row-equal';
      row.appendChild(this.makeButton('Duplicate', 'Ctrl+D', () => this.duplicateSelection()));
      const del = this.makeButton('Delete', 'Del', () => this.deleteSelection());
      del.classList.add('cf-btn-danger');
      row.appendChild(del);
      sec.appendChild(row);
      this.inspectorEl.appendChild(sec);
      return;
    }

    // Default tool settings
    this.renderToolInspector();
  }

  private renderToolInspector(): void {
    const header = document.createElement('div');
    header.className = 'cf-label';
    header.innerHTML = `<span>Tool Settings</span><span>${this.activeTool.toUpperCase()}</span>`;
    this.inspectorEl.appendChild(header);

    // Ink / Stroke Color
    const colorSec = document.createElement('div');
    colorSec.className = 'cf-inspector-section';
    colorSec.innerHTML = `<div class="cf-label"><span>Stroke / Ink Color</span></div>`;
    const swatches = document.createElement('div');
    swatches.className = 'cf-swatches';
    for (const col of INK_SWATCHES) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `cf-swatch${this.strokeColor.toLowerCase() === col.toLowerCase() ? ' active' : ''}`;
      sw.style.background = col;
      sw.title = col;
      sw.addEventListener('click', () => {
        this.strokeColor = col;
        this.renderInspector();
      });
      swatches.appendChild(sw);
    }
    colorSec.appendChild(swatches);
    this.inspectorEl.appendChild(colorSec);

    // Stroke Width
    const widthSec = document.createElement('div');
    widthSec.className = 'cf-inspector-section';
    widthSec.innerHTML = `<div class="cf-label"><span>Stroke Width</span><span>${this.strokeWidth.toFixed(1)}px</span></div>`;
    const range = document.createElement('input');
    range.type = 'range';
    range.className = 'cf-range';
    range.min = '1.5';
    range.max = '14';
    range.step = '0.5';
    range.value = String(this.strokeWidth);
    range.addEventListener('input', () => {
      this.strokeWidth = Number(range.value);
      const labelSpan = widthSec.querySelector('.cf-label span:last-child');
      if (labelSpan) labelSpan.textContent = `${this.strokeWidth.toFixed(1)}px`;
    });
    widthSec.appendChild(range);
    this.inspectorEl.appendChild(widthSec);

    // Sticky note color selector when sticky tool active
    if (this.activeTool === 'sticky') {
      const stickySec = document.createElement('div');
      stickySec.className = 'cf-inspector-section';
      stickySec.innerHTML = `<div class="cf-label"><span>Sticky Note Color</span></div>`;
      const swRow = document.createElement('div');
      swRow.className = 'cf-swatches';
      STICKY_COLORS.forEach((sc, idx) => {
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = `cf-swatch${idx === this.stickyColorIdx ? ' active' : ''}`;
        sw.style.background = sc.bg;
        sw.title = sc.label;
        sw.addEventListener('click', () => {
          this.stickyColorIdx = idx;
          this.renderInspector();
        });
        swRow.appendChild(sw);
      });
      stickySec.appendChild(swRow);
      this.inspectorEl.appendChild(stickySec);
    }

    // Helpful contextual hint
    const hint = document.createElement('div');
    hint.style.fontSize = '11.5px';
    hint.style.lineHeight = '1.5';
    hint.style.color = 'var(--cf-muted)';
    hint.innerHTML =
      '<strong>Pro Tips:</strong> Press <span class="cf-kbd">Ctrl+K</span> for Command Palette, <span class="cf-kbd">G</span> for Snap-to-Grid, <span class="cf-kbd">F</span> for Zen Mode, or drag empty space with <span class="cf-kbd">V</span> to marquee-select.';
    this.inspectorEl.appendChild(hint);
  }

  private renderElementInspector(el: BoardElement): void {
    const top = document.createElement('div');
    top.className = 'cf-label';
    top.innerHTML = `<span>${el.type.toUpperCase()}${el.locked ? ' 🔒' : ''}</span><span>ID ${el.id.slice(-4)}</span>`;
    this.inspectorEl.appendChild(top);

    if (el.type === 'graph') {
      this.renderGraphInspector(el);
    } else if (el.type === 'formula') {
      this.renderFormulaInspector(el);
    } else if (el.type === 'shape') {
      this.renderShapeInspector(el);
    } else if (el.type === 'connector') {
      this.renderConnectorInspector(el);
    } else if (el.type === 'sticky') {
      this.renderStickyInspector(el);
    } else if (el.type === 'text') {
      this.renderTextInspector(el);
    } else if (el.type === 'stroke') {
      this.renderStrokeInspector(el);
    } else if (el.type === 'table') {
      this.renderTableInspector(el);
    } else if (el.type === 'chart') {
      this.renderChartInspector(el);
    } else if (el.type === 'code') {
      this.renderCodeInspector(el);
    }

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'cf-inspector-actions';

    const lockBtn = this.makeButton(
      el.locked ? '🔓 Unlock Object (L)' : '🔒 Lock Object (L)',
      'Lock or unlock to prevent accidental movement (L)',
      () => this.toggleSelectionLock()
    );
    if (el.locked) lockBtn.classList.add('active');
    actionsWrap.appendChild(lockBtn);

    const zStepRow = document.createElement('div');
    zStepRow.className = 'cf-btn-row-equal';
    zStepRow.appendChild(
      this.makeButton('‹ Backward [', 'Send Backward ([)', () => this.reorderSelectedZ('backward'))
    );
    zStepRow.appendChild(
      this.makeButton('› Forward ]', 'Bring Forward (])', () => this.reorderSelectedZ('forward'))
    );
    actionsWrap.appendChild(zStepRow);

    const actions = document.createElement('div');
    actions.className = 'cf-btn-row-equal';
    actions.appendChild(this.makeButton('↑ Front', 'Bring to Front', () => this.reorderSelectedZ('front')));
    actions.appendChild(this.makeButton('↓ Back', 'Send to Back', () => this.reorderSelectedZ('back')));
    actionsWrap.appendChild(actions);

    const actions2 = document.createElement('div');
    actions2.className = 'cf-btn-row-equal';
    actions2.appendChild(this.makeButton('Duplicate', 'Ctrl+D', () => this.duplicateSelection()));
    const del = this.makeButton('Delete', 'Del', () => this.deleteSelection());
    del.classList.add('cf-btn-danger');
    actions2.appendChild(del);
    actionsWrap.appendChild(actions2);

    this.inspectorEl.appendChild(actionsWrap);
  }

  private renderTableInspector(el: TableElement): void {
    const titleSec = document.createElement('div');
    titleSec.className = 'cf-inspector-section';
    titleSec.innerHTML = `<div class="cf-label"><span>Table Title</span></div>`;
    const inp = document.createElement('input');
    inp.className = 'cf-input';
    inp.value = el.title;
    inp.addEventListener('input', () => {
      el.title = inp.value;
      this.markDirty();
    });
    inp.addEventListener('change', () => this.commitHistory());
    titleSec.appendChild(inp);
    this.inspectorEl.appendChild(titleSec);

    const csvSec = document.createElement('div');
    csvSec.className = 'cf-inspector-section';
    csvSec.innerHTML = `<div class="cf-label"><span>Table CSV Data</span></div>`;
    const ta = document.createElement('textarea');
    ta.className = 'cf-textarea cf-mono';
    ta.rows = 6;
    ta.value = [el.headers.join(', '), ...el.rows.map((r) => r.join(', '))].join('\n');
    ta.addEventListener('input', () => {
      const parsed = parseTableRows(ta.value);
      el.headers = parsed.headers;
      el.rows = parsed.rows;
      this.markDirty();
    });
    ta.addEventListener('change', () => this.commitHistory());
    csvSec.appendChild(ta);
    this.inspectorEl.appendChild(csvSec);
  }

  private renderChartInspector(el: ChartElement): void {
    const titleSec = document.createElement('div');
    titleSec.className = 'cf-inspector-section';
    titleSec.innerHTML = `<div class="cf-label"><span>Chart Title</span></div>`;
    const inp = document.createElement('input');
    inp.className = 'cf-input';
    inp.value = el.title;
    inp.addEventListener('input', () => {
      el.title = inp.value;
      this.markDirty();
    });
    inp.addEventListener('change', () => this.commitHistory());
    titleSec.appendChild(inp);
    this.inspectorEl.appendChild(titleSec);

    const dataSec = document.createElement('div');
    dataSec.className = 'cf-inspector-section';
    dataSec.innerHTML = `<div class="cf-label"><span>Rows (Label, Value)</span></div>`;
    const ta = document.createElement('textarea');
    ta.className = 'cf-textarea cf-mono';
    ta.rows = 5;
    ta.value = el.items.map((it) => `${it.label}, ${it.value}`).join('\n');
    ta.addEventListener('input', () => {
      const parsed = parseLabelValueRows(ta.value);
      if (parsed.length > 0) {
        el.items = parsed;
        this.markDirty();
      }
    });
    ta.addEventListener('change', () => this.commitHistory());
    dataSec.appendChild(ta);
    this.inspectorEl.appendChild(dataSec);
  }

  private renderCodeInspector(el: CodeElement): void {
    const titleSec = document.createElement('div');
    titleSec.className = 'cf-inspector-section';
    titleSec.innerHTML = `<div class="cf-label"><span>File Title &amp; Language</span></div>`;
    const row = document.createElement('div');
    row.className = 'cf-grid-2';
    const tInp = document.createElement('input');
    tInp.className = 'cf-input cf-mono';
    tInp.value = el.title;
    tInp.addEventListener('input', () => {
      el.title = tInp.value;
      this.markDirty();
    });
    tInp.addEventListener('change', () => this.commitHistory());

    const lInp = document.createElement('input');
    lInp.className = 'cf-input cf-mono';
    lInp.value = el.language;
    lInp.addEventListener('input', () => {
      el.language = lInp.value;
      this.markDirty();
    });
    lInp.addEventListener('change', () => this.commitHistory());
    row.appendChild(tInp);
    row.appendChild(lInp);
    titleSec.appendChild(row);
    this.inspectorEl.appendChild(titleSec);

    const codeSec = document.createElement('div');
    codeSec.className = 'cf-inspector-section';
    codeSec.innerHTML = `<div class="cf-label"><span>Source Code</span></div>`;
    const ta = document.createElement('textarea');
    ta.className = 'cf-textarea cf-mono';
    ta.rows = 8;
    ta.value = el.code;
    ta.addEventListener('input', () => {
      el.code = ta.value;
      this.markDirty();
    });
    ta.addEventListener('change', () => this.commitHistory());
    codeSec.appendChild(ta);
    this.inspectorEl.appendChild(codeSec);

    this.appendRange('Font Size', el.fontSize, 10, 22, 0.5, (v) => {
      el.fontSize = v;
      this.markDirty();
    }, () => this.commitHistory());
  }

  private renderStrokeInspector(el: StrokeElement): void {
    this.appendColorPicker('Ink Color', el.color, (col) => {
      el.color = col;
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });
    this.appendRange('Width', el.width, 1.5, 28, 0.5, (v) => {
      el.width = v;
      this.markDirty();
    }, () => this.commitHistory());
  }

  private renderShapeInspector(el: ShapeElement): void {
    const labelSec = document.createElement('div');
    labelSec.className = 'cf-inspector-section';
    labelSec.innerHTML = `<div class="cf-label"><span>Shape Label</span></div>`;
    const input = document.createElement('input');
    input.className = 'cf-input';
    input.value = el.label;
    input.placeholder = 'Optional diagram label...';
    input.addEventListener('input', () => {
      el.label = input.value;
      this.markDirty();
    });
    input.addEventListener('change', () => this.commitHistory());
    labelSec.appendChild(input);
    this.inspectorEl.appendChild(labelSec);

    this.appendColorPicker('Stroke Color', el.strokeColor, (col) => {
      el.strokeColor = col;
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });

    const fillSec = document.createElement('div');
    fillSec.className = 'cf-inspector-section';
    fillSec.innerHTML = `<div class="cf-label"><span>Fill Tint</span></div>`;
    const row = document.createElement('div');
    row.className = 'cf-btn-row-equal';
    const noneBtn = this.makeButton('None', '', () => {
      el.fillColor = 'transparent';
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });
    if (el.fillColor === 'transparent') noneBtn.classList.add('active');
    const tintBtn = this.makeButton('Soft Tint', '', () => {
      el.fillColor = hexToRgba(el.strokeColor, 0.16);
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });
    if (el.fillColor !== 'transparent') tintBtn.classList.add('active');
    row.appendChild(noneBtn);
    row.appendChild(tintBtn);
    fillSec.appendChild(row);
    this.inspectorEl.appendChild(fillSec);

    this.appendRange('Border', el.strokeWidth, 1, 10, 0.5, (v) => {
      el.strokeWidth = v;
      this.markDirty();
    }, () => this.commitHistory());
  }

  private renderConnectorInspector(el: ConnectorElement): void {
    this.appendColorPicker('Line Color', el.strokeColor, (col) => {
      el.strokeColor = col;
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });
    this.appendRange('Thickness', el.strokeWidth, 1, 10, 0.5, (v) => {
      el.strokeWidth = v;
      this.markDirty();
    }, () => this.commitHistory());

    const row = document.createElement('div');
    row.className = 'cf-btn-row-equal';
    const kindBtn = this.makeButton(el.kind === 'arrow' ? '→ Arrow' : '— Line', '', () => {
      el.kind = el.kind === 'arrow' ? 'line' : 'arrow';
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });
    const dashBtn = this.makeButton(el.dashed ? 'Dashed' : 'Solid', '', () => {
      el.dashed = !el.dashed;
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });
    row.appendChild(kindBtn);
    row.appendChild(dashBtn);
    this.inspectorEl.appendChild(row);
  }

  private renderTextInspector(el: TextElement): void {
    const sec = document.createElement('div');
    sec.className = 'cf-inspector-section';
    sec.innerHTML = `<div class="cf-label"><span>Text Content</span></div>`;
    const ta = document.createElement('textarea');
    ta.className = 'cf-textarea';
    ta.rows = 3;
    ta.value = el.text;
    ta.addEventListener('input', () => {
      el.text = ta.value;
      this.markDirty();
    });
    ta.addEventListener('change', () => this.commitHistory());
    sec.appendChild(ta);
    this.inspectorEl.appendChild(sec);

    this.appendColorPicker('Text Color', el.color, (col) => {
      el.color = col;
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });
    this.appendRange('Font Size', el.fontSize, 12, 48, 1, (v) => {
      el.fontSize = v;
      this.markDirty();
    }, () => this.commitHistory());
  }

  private renderStickyInspector(el: StickyElement): void {
    const sec = document.createElement('div');
    sec.className = 'cf-inspector-section';
    sec.innerHTML = `<div class="cf-label"><span>Note Text</span></div>`;
    const ta = document.createElement('textarea');
    ta.className = 'cf-textarea';
    ta.rows = 4;
    ta.value = el.text;
    ta.addEventListener('input', () => {
      el.text = ta.value;
      this.markDirty();
    });
    ta.addEventListener('change', () => this.commitHistory());
    sec.appendChild(ta);
    this.inspectorEl.appendChild(sec);

    const colSec = document.createElement('div');
    colSec.className = 'cf-inspector-section';
    colSec.innerHTML = `<div class="cf-label"><span>Paper Color</span></div>`;
    const swRow = document.createElement('div');
    swRow.className = 'cf-swatches';
    for (const sc of STICKY_COLORS) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `cf-swatch${el.color === sc.bg ? ' active' : ''}`;
      sw.style.background = sc.bg;
      sw.title = sc.label;
      sw.addEventListener('click', () => {
        el.color = sc.bg;
        el.textColor = sc.fg;
        this.commitHistory();
        this.markDirty();
        this.renderInspector();
      });
      swRow.appendChild(sw);
    }
    colSec.appendChild(swRow);
    this.inspectorEl.appendChild(colSec);
  }

  private renderFormulaInspector(el: FormulaElement): void {
    const sec = document.createElement('div');
    sec.className = 'cf-inspector-section';
    sec.innerHTML = `<div class="cf-label"><span>LaTeX-like Math Source</span></div>`;
    const ta = document.createElement('textarea');
    ta.className = 'cf-textarea cf-mono';
    ta.rows = 3;
    ta.value = el.source;
    ta.addEventListener('input', () => {
      el.source = ta.value;
      this.markDirty();
    });
    ta.addEventListener('change', () => this.commitHistory());
    sec.appendChild(ta);

    // Quick symbol insert snippets
    const quickRow = document.createElement('div');
    quickRow.style.display = 'flex';
    quickRow.style.flexWrap = 'wrap';
    quickRow.style.gap = '4px';
    const snippets: [string, string][] = [
      ['a/b', '\\frac{a}{b}'],
      ['√x', '\\sqrt{x}'],
      ['∫', '\\int_a^b '],
      ['Σ', '\\sum_{i=1}^n '],
      ['π', '\\pi'],
      ['θ', '\\theta'],
      ['⇒', '\\Rightarrow '],
      ['[M]', '\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}']
    ];
    for (const [lbl, snip] of snippets) {
      const b = this.makeButton(lbl, `Insert ${snip}`, () => {
        const start = ta.selectionStart ?? el.source.length;
        const end = ta.selectionEnd ?? el.source.length;
        el.source = el.source.slice(0, start) + snip + el.source.slice(end);
        ta.value = el.source;
        ta.focus();
        this.commitHistory();
        this.markDirty();
      });
      b.style.padding = '3px 6px';
      b.style.fontSize = '11px';
      quickRow.appendChild(b);
    }
    sec.appendChild(quickRow);
    this.inspectorEl.appendChild(sec);

    this.appendColorPicker('Formula Ink', el.color, (col) => {
      el.color = col;
      el.borderColor = hexToRgba(col, 0.45);
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });
    this.appendRange('Font Size', el.fontSize, 14, 42, 1, (v) => {
      el.fontSize = v;
      this.markDirty();
    }, () => this.commitHistory());
  }

  private renderGraphInspector(el: GraphElement): void {
    // Title
    const titleSec = document.createElement('div');
    titleSec.className = 'cf-inspector-section';
    titleSec.innerHTML = `<div class="cf-label"><span>Graph Title</span></div>`;
    const titleIn = document.createElement('input');
    titleIn.className = 'cf-input';
    titleIn.value = el.title;
    titleIn.addEventListener('input', () => {
      el.title = titleIn.value;
      this.markDirty();
    });
    titleIn.addEventListener('change', () => this.commitHistory());
    titleSec.appendChild(titleIn);
    this.inspectorEl.appendChild(titleSec);

    // Functions list
    const fnSec = document.createElement('div');
    fnSec.className = 'cf-inspector-section';
    fnSec.innerHTML = `<div class="cf-label"><span>Equations f(x)</span></div>`;

    el.functions.forEach((fn, idx) => {
      const wrap = document.createElement('div');
      const row = document.createElement('div');
      row.className = 'cf-fn-row';

      const dot = document.createElement('span');
      dot.className = 'cf-fn-dot';
      dot.style.background = adaptColorForTheme(fn.color, this.doc.theme);
      row.appendChild(dot);

      const inp = document.createElement('input');
      inp.className = 'cf-input cf-mono';
      inp.value = fn.expression;
      inp.placeholder = 'e.g. sin(x) + 0.5*x';
      const errEl = document.createElement('div');
      errEl.className = 'cf-fn-error';

      const validate = () => {
        if (!fn.expression.trim()) {
          errEl.textContent = '';
          return;
        }
        const parsed = parseExpression(fn.expression);
        errEl.textContent = parsed.ok ? '' : parsed.error;
      };
      validate();

      inp.addEventListener('input', () => {
        fn.expression = inp.value;
        validate();
        this.markDirty();
      });
      inp.addEventListener('change', () => this.commitHistory());
      row.appendChild(inp);

      const delBtn = this.makeButton('×', 'Remove function', () => {
        el.functions.splice(idx, 1);
        this.commitHistory();
        this.markDirty();
        this.renderInspector();
      });
      delBtn.style.padding = '3px 6px';
      row.appendChild(delBtn);

      wrap.appendChild(row);
      wrap.appendChild(errEl);
      fnSec.appendChild(wrap);
    });

    const addFnBtn = this.makeButton('+ Add Equation', 'Plot another function', () => {
      const color = GRAPH_COLORS[el.functions.length % GRAPH_COLORS.length]!;
      el.functions.push({
        id: generateId('fn'),
        expression: 'cos(x)',
        color,
        visible: true
      });
      this.commitHistory();
      this.markDirty();
      this.renderInspector();
    });
    fnSec.appendChild(addFnBtn);
    this.inspectorEl.appendChild(fnSec);

    // Axis Bounds + Zoom buttons
    const boundsSec = document.createElement('div');
    boundsSec.className = 'cf-inspector-section';
    boundsSec.innerHTML = `<div class="cf-label"><span>Axes Window</span></div>`;
    const grid = document.createElement('div');
    grid.className = 'cf-grid-2';

    const makeNum = (label: string, val: number, onSet: (n: number) => void) => {
      const box = document.createElement('div');
      box.innerHTML = `<div style="font-size:10px;color:var(--cf-muted);margin-bottom:2px">${label}</div>`;
      const input = document.createElement('input');
      input.type = 'number';
      input.step = '0.5';
      input.className = 'cf-input cf-mono';
      input.value = String(Number(val.toFixed(2)));
      input.addEventListener('change', () => {
        const n = Number(input.value);
        if (Number.isFinite(n)) {
          onSet(n);
          this.commitHistory();
          this.markDirty();
        }
      });
      box.appendChild(input);
      return box;
    };

    grid.appendChild(
      makeNum('xMin', el.xMin, (n) => {
        if (n < el.xMax) el.xMin = n;
      })
    );
    grid.appendChild(
      makeNum('xMax', el.xMax, (n) => {
        if (n > el.xMin) el.xMax = n;
      })
    );
    grid.appendChild(
      makeNum('yMin', el.yMin, (n) => {
        if (n < el.yMax) el.yMin = n;
      })
    );
    grid.appendChild(
      makeNum('yMax', el.yMax, (n) => {
        if (n > el.yMin) el.yMax = n;
      })
    );
    boundsSec.appendChild(grid);

    const zoomRow = document.createElement('div');
    zoomRow.className = 'cf-btn-row-3';
    zoomRow.appendChild(
      this.makeButton('Zoom In', 'Zoom graph axes in', () => {
        this.scaleGraphWindow(el, 0.7);
      })
    );
    zoomRow.appendChild(
      this.makeButton('Zoom Out', 'Zoom graph axes out', () => {
        this.scaleGraphWindow(el, 1.4);
      })
    );
    const intxBtn = this.makeButton(
      el.showIntersections ? 'Intx ON' : 'Intx OFF',
      'Toggle automatic curve intersection markers',
      () => {
        el.showIntersections = !el.showIntersections;
        this.commitHistory();
        this.markDirty();
        this.renderInspector();
      }
    );
    if (el.showIntersections) intxBtn.classList.add('active');
    zoomRow.appendChild(intxBtn);
    boundsSec.appendChild(zoomRow);
    this.inspectorEl.appendChild(boundsSec);
  }

  private scaleGraphWindow(el: GraphElement, factor: number): void {
    const cx = (el.xMin + el.xMax) / 2;
    const cy = (el.yMin + el.yMax) / 2;
    const hx = ((el.xMax - el.xMin) / 2) * factor;
    const hy = ((el.yMax - el.yMin) / 2) * factor;
    el.xMin = cx - hx;
    el.xMax = cx + hx;
    el.yMin = cy - hy;
    el.yMax = cy + hy;
    this.commitHistory();
    this.markDirty();
    this.renderInspector();
  }

  private appendColorPicker(label: string, current: string, onPick: (col: string) => void): void {
    const sec = document.createElement('div');
    sec.className = 'cf-inspector-section';
    sec.innerHTML = `<div class="cf-label"><span>${label}</span></div>`;
    const sws = document.createElement('div');
    sws.className = 'cf-swatches';
    for (const col of INK_SWATCHES) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `cf-swatch${current.toLowerCase() === col.toLowerCase() ? ' active' : ''}`;
      sw.style.background = col;
      sw.addEventListener('click', () => onPick(col));
      sws.appendChild(sw);
    }
    sec.appendChild(sws);
    this.inspectorEl.appendChild(sec);
  }

  private appendRange(
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onInput: (val: number) => void,
    onCommit: () => void
  ): void {
    const sec = document.createElement('div');
    sec.className = 'cf-inspector-section';
    sec.innerHTML = `<div class="cf-label"><span>${label}</span><span>${value.toFixed(1)}</span></div>`;
    const input = document.createElement('input');
    input.type = 'range';
    input.className = 'cf-range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.addEventListener('input', () => {
      const v = Number(input.value);
      onInput(v);
      const sp = sec.querySelector('.cf-label span:last-child');
      if (sp) sp.textContent = v.toFixed(1);
    });
    input.addEventListener('change', onCommit);
    sec.appendChild(input);
    this.inspectorEl.appendChild(sec);
  }

  private bindEvents(): void {
    window.addEventListener('resize', () => this.resizeCanvas());
    if (typeof ResizeObserver !== 'undefined') {
      this.stageResizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this.stageResizeObserver.observe(this.stageEl);
    }
    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    window.addEventListener('keyup', (e) => this.onKeyUp(e));
    window.addEventListener('click', (e) => {
      if (
        this.exportMenuEl.style.display === 'flex' &&
        !(e.target as HTMLElement).closest('.cf-dropdown')
      ) {
        this.exportMenuEl.style.display = 'none';
      }
    });

    this.canvas.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onPointerMove(e));
    this.canvas.addEventListener('pointerup', (e) => this.onPointerUp(e));
    this.canvas.addEventListener('pointercancel', (e) => this.onPointerUp(e));
    this.canvas.addEventListener('dblclick', (e) => this.onDoubleClick(e));
    this.canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private resizeCanvas(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const rect = this.stageEl.getBoundingClientRect();
    const nextW = Math.max(200, Math.round(rect.width || window.innerWidth - 332));
    const nextH = Math.max(160, Math.round(rect.height || window.innerHeight - 102));
    if (
      nextW === this.width &&
      nextH === this.height &&
      this.canvas.width === Math.round(nextW * this.dpr) &&
      this.canvas.height === Math.round(nextH * this.dpr)
    ) {
      return;
    }
    this.width = nextW;
    this.height = nextH;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
    this.markDirty();
  }

  private startLoop(): void {
    const tick = (now: number) => {
      const hasLiveLaser = this.laserTrail.length > 0;
      if (hasLiveLaser) {
        this.laserTrail = this.laserTrail.filter((p) => now - p.t < 820);
        this.dirty = true;
      }

      if (this.dirty) {
        this.dirty = false;
        const slide = this.activeSlide;
        const visibleElements =
          this.playbackStep === null
            ? slide.elements
            : slide.elements.slice(0, Math.min(slide.elements.length, this.playbackStep));

        renderBoard(this.ctx, {
          width: this.width,
          height: this.height,
          dpr: this.dpr,
          theme: this.settings.theme,
          background: slide.background,
          camera: slide.camera,
          elements: visibleElements,
          selectedIds: this.selectedIds,
          hoveredId: this.activeTool === 'select' ? this.hoveredId : null,
          draftElement: this.draftElement,
          marqueeBounds:
            this.pointerMode.kind === 'marquee'
              ? normalizeRect(this.pointerMode.origin, this.pointerMode.current)
              : null,
          alignmentGuides: this.alignmentGuides,
          activeAnchor: this.activeAnchor,
          showAllAnchors:
            this.activeTool === 'line' ||
            this.activeTool === 'arrow' ||
            this.pointerMode.kind === 'draw-connector',
          laserTrail: this.laserTrail,
          now,
          geometry: this.geometry,
          editingElementId: this.editingElementId,
          gridSize: this.settings.gridSize,
          accentColor: this.settings.accentColor,
          fontStyle: this.settings.fontStyle,
          strokeSmoothing: this.settings.strokeSmoothing
        });

        this.minimap.render({
          elements: visibleElements,
          camera: slide.camera,
          viewportWidth: this.width,
          viewportHeight: this.height,
          theme: this.settings.theme,
          accentColor: this.settings.accentColor
        });
      }

      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private markDirty(): void {
    this.dirty = true;
  }

  private screenPointFromEvent(e: PointerEvent | MouseEvent | WheelEvent): Point {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  private onPointerDown(e: PointerEvent): void {
    this.closeInlineEditor();
    const screen = this.screenPointFromEvent(e);
    const world = screenToWorld(screen.x, screen.y, this.activeSlide.camera);
    this.canvas.setPointerCapture(e.pointerId);

    // Pan with Space+Drag or Middle Mouse Button
    if (this.spacePressed || e.button === 1) {
      this.pointerMode = {
        kind: 'pan',
        startScreen: screen,
        startCamera: { x: this.activeSlide.camera.x, y: this.activeSlide.camera.y }
      };
      this.canvas.dataset.cursor = 'grabbing';
      return;
    }

    if (e.button !== 0) return;

    // Exit playback mode if user starts drawing/editing
    if (this.playbackStep !== null && this.activeTool !== 'laser') {
      this.stopPlaybackTimer();
      this.playbackStep = null;
      this.renderPlaybackBar();
    }

    // Check interactive Geometry Tools (Ruler / Protractor) first when in Select mode
    if (this.activeTool === 'select') {
      const geoHit = this.hitTestGeometryTools(world);
      if (geoHit) {
        this.pointerMode = geoHit;
        return;
      }
    }

    // Laser pointer
    if (this.activeTool === 'laser') {
      this.pointerMode = { kind: 'laser' };
      this.laserTrail.push({ x: world.x, y: world.y, t: performance.now() });
      this.markDirty();
      return;
    }

    // Freehand Pen / Highlighter
    if (this.activeTool === 'pen' || this.activeTool === 'highlighter') {
      const isHi = this.activeTool === 'highlighter';
      const stroke: StrokeElement = {
        id: generateId('stk'),
        type: 'stroke',
        tool: this.activeTool,
        points: [{ x: world.x, y: world.y, t: performance.now(), pressure: e.pressure || 0.5 }],
        color: this.strokeColor,
        width: isHi ? Math.max(14, this.strokeWidth * 3.8) : this.strokeWidth,
        opacity: isHi ? 0.34 : 1,
        createdAt: Date.now()
      };
      this.draftElement = stroke;
      this.pointerMode = { kind: 'draw-stroke', stroke };
      this.markDirty();
      return;
    }

    // Eraser
    if (this.activeTool === 'eraser') {
      const erased = this.eraseAt(world);
      this.pointerMode = { kind: 'erase', erasedAny: erased };
      return;
    }

    // Shapes
    if (this.activeTool === 'rect' || this.activeTool === 'ellipse' || this.activeTool === 'diamond') {
      const originPt = this.settings.snapToGrid
        ? snapPointToGrid(world, this.settings.gridSize)
        : world;
      const shape: ShapeElement = {
        id: generateId('shp'),
        type: 'shape',
        shape: this.activeTool,
        x: originPt.x,
        y: originPt.y,
        w: 1,
        h: 1,
        strokeColor: this.strokeColor,
        fillColor: this.fillColor,
        strokeWidth: Math.max(2, this.strokeWidth * 0.8),
        label: '',
        fontSize: 16,
        createdAt: Date.now()
      };
      this.draftElement = shape;
      this.pointerMode = { kind: 'draw-shape', origin: originPt, element: shape };
      this.markDirty();
      return;
    }

    // Connectors (Line / Arrow with Smart Anchor Snapping)
    if (this.activeTool === 'line' || this.activeTool === 'arrow') {
      const snapRadius = 24 / this.activeSlide.camera.zoom;
      const startSnap = findNearestAnchor(this.activeSlide.elements, world, snapRadius);
      const sx = startSnap ? startSnap.x : world.x;
      const sy = startSnap ? startSnap.y : world.y;
      const conn: ConnectorElement = {
        id: generateId('con'),
        type: 'connector',
        kind: this.activeTool,
        x1: sx,
        y1: sy,
        x2: sx,
        y2: sy,
        startAnchor: startSnap ? { elementId: startSnap.elementId, side: startSnap.side } : undefined,
        strokeColor: this.strokeColor,
        strokeWidth: Math.max(2.2, this.strokeWidth * 0.85),
        dashed: false,
        createdAt: Date.now()
      };
      this.draftElement = conn;
      this.pointerMode = { kind: 'draw-connector', element: conn };
      this.markDirty();
      return;
    }

    // Text creation
    if (this.activeTool === 'text') {
      const el: TextElement = {
        id: generateId('txt'),
        type: 'text',
        x: world.x,
        y: world.y,
        w: 220,
        h: 44,
        text: 'New Text',
        fontSize: this.fontSize,
        color: this.strokeColor,
        createdAt: Date.now()
      };
      this.activeSlide.elements.push(el);
      this.selectedIds = new Set([el.id]);
      this.commitHistory();
      this.setTool('select');
      this.openInlineEditor(el);
      return;
    }

    // Sticky Note creation
    if (this.activeTool === 'sticky') {
      const sc = STICKY_COLORS[this.stickyColorIdx] ?? STICKY_COLORS[0]!;
      const el: StickyElement = {
        id: generateId('stk_note'),
        type: 'sticky',
        x: world.x - 105,
        y: world.y - 70,
        w: 210,
        h: 140,
        text: 'Sticky Note...',
        color: sc.bg,
        textColor: sc.fg,
        fontSize: 15,
        createdAt: Date.now()
      };
      this.activeSlide.elements.push(el);
      this.selectedIds = new Set([el.id]);
      this.commitHistory();
      this.setTool('select');
      this.openInlineEditor(el);
      return;
    }

    // Live Math Graph Widget creation
    if (this.activeTool === 'graph') {
      const el: GraphElement = {
        id: generateId('grp'),
        type: 'graph',
        x: world.x - 220,
        y: world.y - 150,
        w: 440,
        h: 320,
        title: 'Interactive Function Plotter',
        xMin: -6.5,
        xMax: 6.5,
        yMin: -4,
        yMax: 4,
        showGrid: true,
        showIntersections: true,
        inspectX: null,
        functions: [
          { id: generateId('fn'), expression: 'sin(x)', color: '#38bdf8', visible: true },
          { id: generateId('fn'), expression: '0.2*x^2 - 1', color: '#f472b6', visible: true }
        ],
        createdAt: Date.now()
      };
      this.activeSlide.elements.push(el);
      this.selectedIds = new Set([el.id]);
      this.commitHistory();
      this.setTool('select');
      this.showToast('Graph widget added — edit equations in the right inspector!');
      return;
    }

    // Math Formula Card creation
    if (this.activeTool === 'formula') {
      const isDark = !THEME_PALETTES[this.settings.theme].isLight;
      const el: FormulaElement = {
        id: generateId('frm'),
        type: 'formula',
        x: world.x - 165,
        y: world.y - 45,
        w: 330,
        h: 92,
        source: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
        fontSize: 23,
        color: isDark ? '#5eead4' : '#1d4ed8',
        bgColor: isDark ? 'rgba(18, 34, 30, 0.92)' : 'rgba(239, 246, 255, 0.95)',
        borderColor: isDark ? 'rgba(94, 234, 212, 0.45)' : 'rgba(37, 99, 235, 0.35)',
        createdAt: Date.now()
      };
      this.activeSlide.elements.push(el);
      this.selectedIds = new Set([el.id]);
      this.commitHistory();
      this.setTool('select');
      this.showToast('Formula card added — customize LaTeX notation in inspector!');
      return;
    }

    // Select mode: check resize handles on single unlocked selected element first
    if (this.selectedIds.size === 1) {
      const selId = [...this.selectedIds][0]!;
      const selEl = this.activeSlide.elements.find((x) => x.id === selId);
      if (selEl && !selEl.locked) {
        const tol = 11 / this.activeSlide.camera.zoom;
        const handle = hitTestResizeHandle(selEl, world, tol);
        if (handle) {
          this.pointerMode = {
            kind: 'resize',
            elementId: selEl.id,
            handle,
            original: structuredClone(selEl)
          };
          return;
        }
      }
    }

    // Hit test top-most element
    const hitTol = 8 / this.activeSlide.camera.zoom;
    let hitEl: BoardElement | null = null;
    for (let i = this.activeSlide.elements.length - 1; i >= 0; i--) {
      const candidate = this.activeSlide.elements[i]!;
      if (hitTestElement(candidate, world, hitTol)) {
        hitEl = candidate;
        break;
      }
    }

    if (hitEl) {
      if (e.shiftKey) {
        if (this.selectedIds.has(hitEl.id)) this.selectedIds.delete(hitEl.id);
        else this.selectedIds.add(hitEl.id);
      } else if (!this.selectedIds.has(hitEl.id)) {
        this.selectedIds = new Set([hitEl.id]);
      }

      const snapshots = new Map<string, BoardElement>();
      for (const el of this.activeSlide.elements) {
        if (this.selectedIds.has(el.id) && !el.locked) {
          snapshots.set(el.id, structuredClone(el));
        }
      }
      if (snapshots.size > 0) {
        this.pointerMode = { kind: 'drag-elements', startWorld: world, snapshots, moved: false };
      } else if (hitEl.locked) {
        this.showToast('Object is locked — press L to unlock');
      }
      this.renderInspector();
      this.markDirty();
    } else {
      const initialSelected = e.shiftKey ? new Set(this.selectedIds) : new Set<string>();
      if (!e.shiftKey) this.selectedIds.clear();
      this.pointerMode = {
        kind: 'marquee',
        origin: world,
        current: world,
        additive: e.shiftKey,
        initialSelected
      };
      this.renderInspector();
      this.markDirty();
    }
  }

  private onPointerMove(e: PointerEvent): void {
    const screen = this.screenPointFromEvent(e);
    const world = screenToWorld(screen.x, screen.y, this.activeSlide.camera);

    // Hover feedback when idle
    if (this.pointerMode.kind === 'idle') {
      if (this.activeTool === 'line' || this.activeTool === 'arrow') {
        const snap = findNearestAnchor(
          this.activeSlide.elements,
          world,
          24 / this.activeSlide.camera.zoom
        );
        if (snap?.elementId !== this.activeAnchor?.elementId || snap?.side !== this.activeAnchor?.side) {
          this.activeAnchor = snap;
          this.markDirty();
        }
      } else if (this.activeAnchor) {
        this.activeAnchor = null;
        this.markDirty();
      }

      // Live hover inspection over Graph widgets
      this.updateGraphHoverInspection(world);

      // Update hover highlight & directional resize cursors in Select mode
      if (this.activeTool === 'select' && !this.spacePressed) {
        this.updateSelectHoverCursor(world);
      }
      return;
    }

    switch (this.pointerMode.kind) {
      case 'pan': {
        const dx = screen.x - this.pointerMode.startScreen.x;
        const dy = screen.y - this.pointerMode.startScreen.y;
        this.activeSlide.camera.x = this.pointerMode.startCamera.x + dx;
        this.activeSlide.camera.y = this.pointerMode.startCamera.y + dy;
        this.markDirty();
        return;
      }
      case 'laser': {
        this.laserTrail.push({ x: world.x, y: world.y, t: performance.now() });
        this.markDirty();
        return;
      }
      case 'draw-stroke': {
        const pts = this.pointerMode.stroke.points;
        const last = pts[pts.length - 1]!;
        let target = world;
        // Snap along Ruler top edge if ruler is visible and cursor is close!
        if (this.geometry.ruler.visible) {
          target = this.snapPointToRulerEdge(world, 16 / this.activeSlide.camera.zoom);
        }
        if (Math.hypot(target.x - last.x, target.y - last.y) >= 1.5 / this.activeSlide.camera.zoom) {
          pts.push({ x: target.x, y: target.y, t: performance.now(), pressure: e.pressure || 0.5 });
          this.markDirty();
        }
        return;
      }
      case 'erase': {
        if (this.eraseAt(world)) {
          this.pointerMode.erasedAny = true;
        }
        return;
      }
      case 'draw-shape': {
        const targetPt = this.settings.snapToGrid
          ? snapPointToGrid(world, this.settings.gridSize)
          : world;
        let dx = targetPt.x - this.pointerMode.origin.x;
        let dy = targetPt.y - this.pointerMode.origin.y;
        if (e.shiftKey) {
          const size = Math.max(Math.abs(dx), Math.abs(dy));
          dx = Math.sign(dx || 1) * size;
          dy = Math.sign(dy || 1) * size;
        }
        this.pointerMode.element.x = dx >= 0 ? this.pointerMode.origin.x : this.pointerMode.origin.x + dx;
        this.pointerMode.element.y = dy >= 0 ? this.pointerMode.origin.y : this.pointerMode.origin.y + dy;
        this.pointerMode.element.w = Math.abs(dx);
        this.pointerMode.element.h = Math.abs(dy);
        this.markDirty();
        return;
      }
      case 'draw-connector': {
        const snap = findNearestAnchor(
          this.activeSlide.elements,
          world,
          24 / this.activeSlide.camera.zoom
        );
        this.activeAnchor = snap;
        this.pointerMode.element.x2 = snap ? snap.x : world.x;
        this.pointerMode.element.y2 = snap ? snap.y : world.y;
        this.pointerMode.element.endAnchor = snap
          ? { elementId: snap.elementId, side: snap.side }
          : undefined;
        this.markDirty();
        return;
      }
      case 'drag-elements': {
        const dragMode = this.pointerMode;
        let dx = world.x - dragMode.startWorld.x;
        let dy = world.y - dragMode.startWorld.y;
        if (Math.hypot(dx, dy) > 1.5) dragMode.moved = true;

        const movingSnaps = Array.from(dragMode.snapshots.values());
        const movingBounds = getSelectionBounds(movingSnaps);
        const movingIdSet = new Set(dragMode.snapshots.keys());

        if (movingBounds && !e.altKey) {
          const candidateBounds: Bounds = {
            x: movingBounds.x + dx,
            y: movingBounds.y + dy,
            w: movingBounds.w,
            h: movingBounds.h
          };
          const otherBounds = this.activeSlide.elements
            .filter((el) => !movingIdSet.has(el.id) && el.type !== 'stroke' && el.type !== 'connector')
            .map((el) => getElementBounds(el));

          const snapped = computeAlignmentSnap(candidateBounds, otherBounds, {
            threshold: 7 / this.activeSlide.camera.zoom,
            enableSmartGuides: this.settings.smartGuides,
            snapToGrid: this.settings.snapToGrid,
            gridSize: this.settings.gridSize
          });
          dx += snapped.dx;
          dy += snapped.dy;
          this.alignmentGuides = snapped.guides;
        } else {
          this.alignmentGuides = [];
        }

        this.activeSlide.elements = this.activeSlide.elements.map((el) => {
          const snap = dragMode.snapshots.get(el.id);
          return snap ? translateElement(snap, dx, dy, movingIdSet) : el;
        });
        this.activeSlide.elements = syncAttachedConnectors(this.activeSlide.elements);
        this.markDirty();
        return;
      }
      case 'resize': {
        const resizeMode = this.pointerMode;
        const idx = this.activeSlide.elements.findIndex((x) => x.id === resizeMode.elementId);
        if (idx >= 0) {
          const target = resizeMode.original;
          const resizePt =
            this.settings.snapToGrid && target.type !== 'connector'
              ? snapPointToGrid(world, this.settings.gridSize)
              : world;
          let updated = resizeElementWithHandle(target, resizeMode.handle, resizePt);
          // Snap connector endpoints during handle drag
          if (updated.type === 'connector') {
            const snap = findNearestAnchor(
              this.activeSlide.elements,
              world,
              22 / this.activeSlide.camera.zoom,
              updated.id
            );
            this.activeAnchor = snap;
            if (snap) {
              if (resizeMode.handle === 'start') {
                updated = {
                  ...updated,
                  x1: snap.x,
                  y1: snap.y,
                  startAnchor: { elementId: snap.elementId, side: snap.side }
                };
              } else if (resizeMode.handle === 'end') {
                updated = {
                  ...updated,
                  x2: snap.x,
                  y2: snap.y,
                  endAnchor: { elementId: snap.elementId, side: snap.side }
                };
              }
            }
          }
          this.activeSlide.elements[idx] = updated;
          this.activeSlide.elements = syncAttachedConnectors(this.activeSlide.elements);
          this.markDirty();
        }
        return;
      }
      case 'marquee': {
        this.pointerMode.current = world;
        const rect = normalizeRect(this.pointerMode.origin, this.pointerMode.current);
        this.selectedIds = selectElementsInMarquee(
          this.activeSlide.elements,
          rect,
          this.pointerMode.initialSelected,
          this.pointerMode.additive
        );
        this.markDirty();
        return;
      }
      case 'drag-ruler': {
        this.geometry.ruler.x = world.x - this.pointerMode.offsetX;
        this.geometry.ruler.y = world.y - this.pointerMode.offsetY;
        this.markDirty();
        return;
      }
      case 'rotate-ruler': {
        let ang = Math.atan2(world.y - this.geometry.ruler.y, world.x - this.geometry.ruler.x);
        if (e.shiftKey) {
          ang = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12); // 15 deg snap
        }
        this.geometry.ruler.angle = ang;
        this.markDirty();
        return;
      }
      case 'drag-protractor': {
        this.geometry.protractor.x = world.x - this.pointerMode.offsetX;
        this.geometry.protractor.y = world.y - this.pointerMode.offsetY;
        this.markDirty();
        return;
      }
      case 'rotate-protractor': {
        let ang = Math.atan2(world.y - this.geometry.protractor.y, world.x - this.geometry.protractor.x) + Math.PI / 2;
        if (e.shiftKey) {
          ang = Math.round(ang / (Math.PI / 12)) * (Math.PI / 12);
        }
        this.geometry.protractor.angle = ang;
        this.markDirty();
        return;
      }
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (this.canvas.hasPointerCapture(e.pointerId)) {
      this.canvas.releasePointerCapture(e.pointerId);
    }

    const mode = this.pointerMode;
    this.pointerMode = { kind: 'idle' };
    this.updateCursor();

    if (mode.kind === 'draw-stroke') {
      const cleaned = filterPoints(mode.stroke.points, 1.4 / this.activeSlide.camera.zoom);
      mode.stroke.points = cleaned;
      if (cleaned.length >= 1) {
        this.activeSlide.elements.push(mode.stroke);
        this.commitHistory();
      }
      this.draftElement = null;
      this.renderPlaybackBar();
      this.markDirty();
    } else if (mode.kind === 'erase') {
      if (mode.erasedAny) {
        this.commitHistory();
        this.renderPlaybackBar();
      }
    } else if (mode.kind === 'draw-shape') {
      if (mode.element.w >= 8 && mode.element.h >= 8) {
        this.activeSlide.elements.push(mode.element);
        this.selectedIds = new Set([mode.element.id]);
        this.commitHistory();
        this.renderInspector();
        this.renderPlaybackBar();
      }
      this.draftElement = null;
      this.markDirty();
    } else if (mode.kind === 'draw-connector') {
      const len = Math.hypot(
        mode.element.x2 - mode.element.x1,
        mode.element.y2 - mode.element.y1
      );
      if (len >= 8) {
        this.activeSlide.elements.push(mode.element);
        this.selectedIds = new Set([mode.element.id]);
        this.commitHistory();
        this.renderInspector();
        this.renderPlaybackBar();
      }
      this.draftElement = null;
      this.activeAnchor = null;
      this.markDirty();
    } else if (mode.kind === 'drag-elements') {
      this.alignmentGuides = [];
      if (mode.moved) {
        this.commitHistory();
      }
      this.markDirty();
    } else if (mode.kind === 'resize') {
      this.activeAnchor = null;
      this.commitHistory();
    } else if (mode.kind === 'marquee') {
      this.renderInspector();
      this.markDirty();
    } else if (mode.kind === 'pan') {
      this.scheduleSave();
    }
  }

  private onDoubleClick(e: MouseEvent): void {
    const screen = this.screenPointFromEvent(e);
    const world = screenToWorld(screen.x, screen.y, this.activeSlide.camera);
    const tol = 8 / this.activeSlide.camera.zoom;

    for (let i = this.activeSlide.elements.length - 1; i >= 0; i--) {
      const el = this.activeSlide.elements[i]!;
      if (!hitTestElement(el, world, tol)) continue;
      if (el.locked) {
        this.showToast('Object is locked — press L to unlock before editing');
        return;
      }

      if (el.type === 'text' || el.type === 'sticky') {
        this.selectedIds = new Set([el.id]);
        this.openInlineEditor(el);
        return;
      }
      if (el.type === 'shape') {
        const nextLabel = window.prompt('Edit shape label:', el.label);
        if (nextLabel !== null) {
          el.label = nextLabel;
          this.commitHistory();
          this.renderInspector();
          this.markDirty();
        }
        return;
      }
      if (el.type === 'formula') {
        const nextSrc = window.prompt('Edit LaTeX-like formula:', el.source);
        if (nextSrc !== null && nextSrc.trim()) {
          el.source = nextSrc.trim();
          this.commitHistory();
          this.renderInspector();
          this.markDirty();
        }
        return;
      }
    }
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault();
    const screen = this.screenPointFromEvent(e);
    // Smooth zoom toward cursor
    const factor = Math.exp(-e.deltaY * 0.0014);
    this.activeSlide.camera = zoomAtPoint(
      this.activeSlide.camera,
      screen.x,
      screen.y,
      this.activeSlide.camera.zoom * factor
    );
    this.syncZoomLabel();
    this.markDirty();
  }

  private onKeyDown(e: KeyboardEvent): void {
    const ctrl = e.ctrlKey || e.metaKey;

    // Global Ctrl+K Command Palette works anywhere
    if (ctrl && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (this.commandPalette.isOpen) this.commandPalette.close();
      else this.openCommandPalette();
      return;
    }

    const target = e.target as HTMLElement | null;
    const isInput =
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

    if (e.key === 'Escape') {
      if (this.commandPalette.isOpen) {
        this.commandPalette.close();
        return;
      }
      if (this.customizeModal.isOpen) {
        this.customizeModal.close();
        return;
      }
      if (this.shortcutsModalEl) {
        this.toggleShortcutsModal();
        return;
      }
      if (this.addonsDrawer.isOpen) {
        this.addonsDrawer.close();
        this.addonsBtn.classList.remove('active');
        return;
      }
      if (this.zenMode) {
        this.toggleZenMode(false);
        return;
      }
      if (this.inlineEditor) {
        this.closeInlineEditor();
        return;
      }
      this.selectedIds.clear();
      this.setTool('select');
      this.renderInspector();
      this.markDirty();
      return;
    }

    if (isInput) return;

    if (ctrl && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) this.redo();
      else this.undo();
      return;
    }
    if (ctrl && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      this.redo();
      return;
    }
    if (ctrl && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      this.copySelection();
      return;
    }
    if (ctrl && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      this.pasteClipboard();
      return;
    }
    if (ctrl && e.key.toLowerCase() === 'd') {
      e.preventDefault();
      this.duplicateSelection();
      return;
    }
    if (ctrl && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      this.selectedIds = new Set(this.activeSlide.elements.map((el) => el.id));
      this.renderInspector();
      this.markDirty();
      return;
    }

    if (e.code === 'Space') {
      e.preventDefault();
      if (!this.spacePressed) {
        this.spacePressed = true;
        this.updateCursor();
      }
      return;
    }

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.selectedIds.size > 0) {
        e.preventDefault();
        this.deleteSelection();
      }
      return;
    }

    if (e.key === '?' || (e.shiftKey && e.key === '/')) {
      this.toggleShortcutsModal();
      return;
    }

    if (e.key === '=' || e.key === '+') {
      this.stepZoom(1.18);
      return;
    }
    if (e.key === '-') {
      this.stepZoom(1 / 1.18);
      return;
    }
    if (e.key === '0') {
      this.fitSlideToViewport();
      return;
    }
    if (e.key === 'PageUp') {
      this.stepSlide(-1);
      return;
    }
    if (e.key === 'PageDown') {
      this.stepSlide(1);
      return;
    }
    if (e.key === '[' || e.key === '{') {
      if (this.selectedIds.size > 0) {
        this.reorderSelectedZ(e.shiftKey ? 'back' : 'backward');
      } else {
        this.stepPlayback(-1);
      }
      return;
    }
    if (e.key === ']' || e.key === '}') {
      if (this.selectedIds.size > 0) {
        this.reorderSelectedZ(e.shiftKey ? 'front' : 'forward');
      } else {
        this.stepPlayback(1);
      }
      return;
    }
    if (e.key === '1') {
      this.rulerBtn.click();
      return;
    }
    if (e.key === '2') {
      this.protractorBtn.click();
      return;
    }

    if (ctrl || e.altKey) return;

    const lower = e.key.toLowerCase();

    // v3 Controllability & View Shortcuts
    if (lower === 'g') {
      this.toggleSnapToGrid();
      return;
    }
    if (lower === 'f') {
      this.toggleZenMode();
      return;
    }
    if (lower === 'l') {
      if (this.selectedIds.size > 0) {
        this.toggleSelectionLock();
      } else {
        this.showToast('Select an object first to Lock / Unlock (L)');
      }
      return;
    }

    // Tool shortcuts
    const map: Record<string, ToolType> = {
      v: 'select',
      p: 'pen',
      h: 'highlighter',
      e: 'eraser',
      r: 'rect',
      o: 'ellipse',
      d: 'diamond',
      i: 'line',
      a: 'arrow',
      t: 'text',
      s: 'sticky',
      m: 'graph',
      n: 'formula',
      q: 'laser'
    };
    const nextTool = map[lower];
    if (nextTool) {
      this.setTool(nextTool);
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (e.code === 'Space') {
      this.spacePressed = false;
      this.updateCursor();
    }
  }

  private hitTestGeometryTools(world: Point): PointerMode | null {
    // Protractor hit check
    if (this.geometry.protractor.visible) {
      const p = this.geometry.protractor;
      const dx = world.x - p.x;
      const dy = world.y - p.y;
      const c = Math.cos(-p.angle);
      const s = Math.sin(-p.angle);
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.hypot(lx, ly + p.radius) <= 16) {
        return { kind: 'rotate-protractor' };
      }
      const dist = Math.hypot(lx, ly);
      if (ly <= 8 && dist <= p.radius + 6) {
        return { kind: 'drag-protractor', offsetX: world.x - p.x, offsetY: world.y - p.y };
      }
    }

    // Ruler hit check
    if (this.geometry.ruler.visible) {
      const r = this.geometry.ruler;
      const dx = world.x - r.x;
      const dy = world.y - r.y;
      const c = Math.cos(-r.angle);
      const s = Math.sin(-r.angle);
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.hypot(lx - (r.length - 16), ly - 28) <= 16) {
        return { kind: 'rotate-ruler' };
      }
      if (lx >= -6 && lx <= r.length + 6 && ly >= -6 && ly <= 60) {
        return { kind: 'drag-ruler', offsetX: world.x - r.x, offsetY: world.y - r.y };
      }
    }

    return null;
  }

  private snapPointToRulerEdge(world: Point, threshold: number): Point {
    return snapPointToRuler(world, this.geometry.ruler, threshold);
  }

  private updateGraphHoverInspection(world: Point): void {
    let changed = false;
    for (const el of this.activeSlide.elements) {
      if (el.type !== 'graph') continue;
      const area = getGraphPlotArea(el);
      const inside =
        world.x >= area.x &&
        world.x <= area.x + area.w &&
        world.y >= area.y &&
        world.y <= area.y + area.h;

      if (inside) {
        const nextX = el.xMin + ((world.x - area.x) / area.w) * (el.xMax - el.xMin);
        if (el.inspectX === null || Math.abs(el.inspectX - nextX) > 1e-3) {
          el.inspectX = nextX;
          changed = true;
        }
      }
    }
    if (changed) this.markDirty();
  }

  private updateSelectHoverCursor(world: Point): void {
    // Check geometry tools first
    const geoHit = this.hitTestGeometryTools(world);
    if (geoHit) {
      this.canvas.style.cursor =
        geoHit.kind === 'rotate-ruler' || geoHit.kind === 'rotate-protractor' ? 'grab' : 'move';
      return;
    }

    // Check resize handles on single unlocked selection
    if (this.selectedIds.size === 1) {
      const selId = [...this.selectedIds][0]!;
      const selEl = this.activeSlide.elements.find((e) => e.id === selId);
      if (selEl && !selEl.locked) {
        const handle = hitTestResizeHandle(selEl, world, 11 / this.activeSlide.camera.zoom);
        if (handle) {
          this.canvas.style.cursor = cursorForHandle(handle);
          return;
        }
      }
    }

    // Check element hover
    const tol = 8 / this.activeSlide.camera.zoom;
    let found: string | null = null;
    for (let i = this.activeSlide.elements.length - 1; i >= 0; i--) {
      const el = this.activeSlide.elements[i]!;
      if (hitTestElement(el, world, tol)) {
        found = el.id;
        break;
      }
    }
    if (found !== this.hoveredId) {
      this.hoveredId = found;
      this.markDirty();
    }
    this.canvas.style.cursor = found ? 'move' : '';
  }

  private reorderSelectedZ(direction: ZOrderAction): void {
    if (this.selectedIds.size === 0) return;
    this.activeSlide.elements = reorderElementsZ(this.activeSlide.elements, this.selectedIds, direction);
    this.commitHistory();
    this.markDirty();
  }

  private toggleSelectionLock(): void {
    if (this.selectedIds.size === 0) return;
    const res = toggleLockElements(this.activeSlide.elements, this.selectedIds);
    this.activeSlide.elements = res.elements;
    this.commitHistory();
    this.renderInspector();
    this.markDirty();
    this.showToast(res.locked ? '🔒 Locked selected object(s)' : '🔓 Unlocked selected object(s)');
  }

  private eraseAt(world: Point): boolean {
    const tol = 14 / this.activeSlide.camera.zoom;
    const before = this.activeSlide.elements.length;
    this.activeSlide.elements = this.activeSlide.elements.filter((el) => {
      if (el.locked) return true;
      if (hitTestElement(el, world, tol)) {
        this.selectedIds.delete(el.id);
        return false;
      }
      return true;
    });
    if (this.activeSlide.elements.length !== before) {
      this.markDirty();
      return true;
    }
    return false;
  }

  private openInlineEditor(el: TextElement | StickyElement): void {
    this.closeInlineEditor();
    this.editingElementId = el.id;

    const cam = this.activeSlide.camera;
    const tl = worldToScreen(el.x, el.y, cam);
    const ta = document.createElement('textarea');
    ta.className = 'cf-inline-editor';
    ta.value = el.text;
    ta.style.left = `${tl.x}px`;
    ta.style.top = `${tl.y}px`;
    ta.style.width = `${Math.max(150, el.w * cam.zoom)}px`;
    ta.style.height = `${Math.max(60, el.h * cam.zoom)}px`;
    ta.style.fontSize = `${Math.max(12, el.fontSize * cam.zoom)}px`;
    ta.style.fontFamily = 'var(--cf-board-font, var(--cf-font))';
    ta.style.color =
      el.type === 'sticky' ? el.textColor : adaptColorForTheme(el.color, this.doc.theme);
    if (el.type === 'sticky') {
      ta.style.background = el.color;
    }

    ta.addEventListener('blur', () => this.closeInlineEditor());
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        this.closeInlineEditor();
      }
    });

    this.inlineEditor = ta;
    this.stageEl.appendChild(ta);
    ta.focus();
    ta.select();
    this.markDirty();
  }

  private closeInlineEditor(): void {
    if (!this.inlineEditor || !this.editingElementId) return;
    const el = this.activeSlide.elements.find((e) => e.id === this.editingElementId);
    if (el && (el.type === 'text' || el.type === 'sticky')) {
      const nextText = this.inlineEditor.value;
      if (nextText !== el.text) {
        el.text = nextText;
        if (el.type === 'text') {
          const lines = nextText.split('\n');
          el.h = Math.max(40, lines.length * el.fontSize * 1.38 + 12);
          el.w = Math.max(160, Math.max(...lines.map((l) => l.length)) * el.fontSize * 0.62 + 24);
        }
        this.commitHistory();
      }
    }
    this.inlineEditor.remove();
    this.inlineEditor = null;
    this.editingElementId = null;
    this.renderInspector();
    this.markDirty();
  }

  // Tool & View Actions
  private setTool(tool: ToolType): void {
    this.activeTool = tool;
    if (tool !== 'select') {
      this.selectedIds.clear();
    }
    this.renderToolbar();
    this.renderInspector();
    this.updateCursor();
    this.markDirty();
  }

  private updateCursor(): void {
    this.canvas.style.cursor = '';
    if (this.spacePressed) {
      this.canvas.dataset.cursor = 'grab';
      return;
    }
    if (this.activeTool === 'select') this.canvas.dataset.cursor = 'default';
    else if (this.activeTool === 'text') this.canvas.dataset.cursor = 'text';
    else if (this.activeTool === 'eraser') this.canvas.dataset.cursor = 'eraser';
    else this.canvas.dataset.cursor = 'crosshair';
  }

  private stepZoom(factor: number): void {
    this.activeSlide.camera = zoomAtPoint(
      this.activeSlide.camera,
      this.width / 2,
      this.height / 2,
      this.activeSlide.camera.zoom * factor
    );
    this.syncZoomLabel();
    this.markDirty();
  }

  private resetView(): void {
    this.activeSlide.camera = { x: 48, y: 40, zoom: 1 };
    this.syncZoomLabel();
    this.markDirty();
  }

  private fitSlideToViewport(slide: Slide = this.activeSlide): void {
    const b = getSelectionBounds(slide.elements);
    slide.camera = computeFitCamera(b, this.width, this.height);
    if (slide.id === this.activeSlide.id) {
      this.syncZoomLabel();
      this.markDirty();
    }
  }

  // History & Clipboard
  private commitHistory(): void {
    this.doc.updatedAt = Date.now();
    this.history.push(this.doc);
    this.syncTopControls();
    this.scheduleSave();
  }

  private undo(): void {
    const prev = this.history.undo();
    if (!prev) return;
    this.doc = prev;
    this.selectedIds.clear();
    this.syncAllUi();
    this.scheduleSave();
    this.markDirty();
  }

  private redo(): void {
    const next = this.history.redo();
    if (!next) return;
    this.doc = next;
    this.selectedIds.clear();
    this.syncAllUi();
    this.scheduleSave();
    this.markDirty();
  }

  private copySelection(): void {
    const picked = this.activeSlide.elements.filter((e) => this.selectedIds.has(e.id));
    if (picked.length === 0) return;
    this.clipboard = structuredClone(picked);
    this.showToast(`Copied ${picked.length} item(s)`);
  }

  private pasteClipboard(): void {
    if (this.clipboard.length === 0) return;
    const idMap = new Map<string, string>();
    for (const el of this.clipboard) {
      idMap.set(el.id, generateId(el.type.slice(0, 3)));
    }
    const sourceIds = new Set(this.clipboard.map((e) => e.id));
    const pasted: BoardElement[] = this.clipboard.map((el) => {
      const shifted = translateElement(structuredClone(el), 28, 28, sourceIds);
      shifted.id = idMap.get(el.id)!;
      shifted.locked = false;
      shifted.createdAt = Date.now();
      if (shifted.type === 'connector') {
        if (shifted.startAnchor && idMap.has(shifted.startAnchor.elementId)) {
          shifted.startAnchor = {
            ...shifted.startAnchor,
            elementId: idMap.get(shifted.startAnchor.elementId)!
          };
        }
        if (shifted.endAnchor && idMap.has(shifted.endAnchor.elementId)) {
          shifted.endAnchor = {
            ...shifted.endAnchor,
            elementId: idMap.get(shifted.endAnchor.elementId)!
          };
        }
      }
      return shifted;
    });
    this.activeSlide.elements.push(...pasted);
    this.selectedIds = new Set(pasted.map((e) => e.id));
    this.clipboard = structuredClone(pasted);
    this.commitHistory();
    this.renderInspector();
    this.renderPlaybackBar();
    this.markDirty();
  }

  private duplicateSelection(): void {
    this.copySelection();
    this.pasteClipboard();
  }

  private deleteSelection(): void {
    if (this.selectedIds.size === 0) return;
    let skippedLocked = 0;
    const before = this.activeSlide.elements.length;
    this.activeSlide.elements = this.activeSlide.elements.filter((el) => {
      if (!this.selectedIds.has(el.id)) return true;
      if (el.locked) {
        skippedLocked++;
        return true;
      }
      this.selectedIds.delete(el.id);
      return false;
    });
    if (this.activeSlide.elements.length !== before) {
      this.commitHistory();
      this.renderInspector();
      this.renderPlaybackBar();
      this.markDirty();
    }
    if (skippedLocked > 0) {
      this.showToast(`Kept ${skippedLocked} locked object(s) — press L to unlock`);
    }
  }

  // Slide Deck Management
  private switchSlide(id: string): void {
    this.stopPlaybackTimer();
    this.playbackStep = null;
    this.doc.activeSlideId = id;
    this.selectedIds.clear();
    this.fitSlideToViewport();
    this.syncAllUi();
    this.scheduleSave();
    this.markDirty();
  }

  private stepSlide(delta: number): void {
    const idx = this.doc.slides.findIndex((s) => s.id === this.activeSlide.id);
    if (idx < 0) return;
    const next = Math.min(this.doc.slides.length - 1, Math.max(0, idx + delta));
    if (next !== idx) this.switchSlide(this.doc.slides[next]!.id);
  }

  private addSlide(): void {
    const slide = createBlankSlide(this.doc.slides.length + 1);
    this.doc.slides.push(slide);
    this.doc.activeSlideId = slide.id;
    this.selectedIds.clear();
    this.commitHistory();
    this.syncAllUi();
    this.markDirty();
  }

  private duplicateSlide(): void {
    const copy = structuredClone(this.activeSlide);
    copy.id = generateId('slide');
    copy.title = `${copy.title} (Copy)`;
    copy.elements = copy.elements.map((e) => ({ ...e, id: generateId(e.type.slice(0, 3)) }));
    const idx = this.doc.slides.findIndex((s) => s.id === this.activeSlide.id);
    this.doc.slides.splice(idx + 1, 0, copy);
    this.doc.activeSlideId = copy.id;
    this.commitHistory();
    this.syncAllUi();
    this.markDirty();
  }

  private reorderSlide(delta: number): void {
    const idx = this.doc.slides.findIndex((s) => s.id === this.activeSlide.id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= this.doc.slides.length) return;
    const [moved] = this.doc.slides.splice(idx, 1);
    this.doc.slides.splice(target, 0, moved!);
    this.commitHistory();
    this.renderSlidesBar();
  }

  private deleteSlide(): void {
    if (this.doc.slides.length <= 1) return;
    const idx = this.doc.slides.findIndex((s) => s.id === this.activeSlide.id);
    this.doc.slides.splice(idx, 1);
    const nextSlide = this.doc.slides[Math.max(0, idx - 1)]!;
    this.doc.activeSlideId = nextSlide.id;
    this.selectedIds.clear();
    this.commitHistory();
    this.syncAllUi();
    this.markDirty();
  }

  private clearCurrentSlide(): void {
    if (this.activeSlide.elements.length === 0) return;
    this.activeSlide.elements = [];
    this.selectedIds.clear();
    this.commitHistory();
    this.syncAllUi();
    this.markDirty();
    this.showToast('Cleared slide canvas');
  }

  // Step-by-Step Playback
  private stepPlayback(delta: number): void {
    const total = this.activeSlide.elements.length;
    if (total === 0) return;
    this.stopPlaybackTimer();
    const cur = this.playbackStep === null ? total : this.playbackStep;
    const next = Math.min(total, Math.max(0, cur + delta));
    this.playbackStep = next >= total ? null : next;
    this.renderPlaybackBar();
    this.markDirty();
  }

  private togglePlayback(): void {
    const total = this.activeSlide.elements.length;
    if (total === 0) return;
    if (this.playbackPlaying) {
      this.stopPlaybackTimer();
      this.renderPlaybackBar();
      return;
    }

    if (this.playbackStep === null || this.playbackStep >= total) {
      this.playbackStep = 0;
    }
    this.playbackPlaying = true;
    this.renderPlaybackBar();
    this.markDirty();

    this.playbackTimer = window.setInterval(() => {
      const count = this.activeSlide.elements.length;
      if (this.playbackStep === null) {
        this.stopPlaybackTimer();
        return;
      }
      if (this.playbackStep < count) {
        this.playbackStep++;
        this.renderPlaybackBar();
        this.markDirty();
      } else {
        this.stopPlaybackTimer();
        this.playbackStep = null;
        this.renderPlaybackBar();
        this.markDirty();
      }
    }, this.playbackSpeedMs);
  }

  private stopPlaybackTimer(): void {
    this.playbackPlaying = false;
    if (this.playbackTimer !== null) {
      window.clearInterval(this.playbackTimer);
      this.playbackTimer = null;
    }
  }

  // Workspace Customisation, Zen Mode, Command Palette & Add-Ons
  private updateWorkspaceSettings(patch: Partial<WorkspaceSettings>): void {
    const prevTheme = this.settings.theme;
    this.settings = { ...this.settings, ...patch };
    this.doc.theme = this.settings.theme;
    if (patch.theme && patch.theme !== prevTheme) {
      this.strokeColor = THEME_PALETTES[patch.theme].defaultInk;
    }
    this.addonRegistry.syncState(this.settings.enabledAddons);
    saveWorkspaceSettings(this.settings);
    applyWorkspaceSettingsToDocument(this.settings);
    this.applyChromeSettings();
    this.syncAllUi();
    this.markDirty();
  }

  private handleResetWorkspaceDefaults(): void {
    this.settings = resetWorkspaceSettings();
    this.doc.theme = this.settings.theme;
    this.strokeColor = THEME_PALETTES[this.settings.theme].defaultInk;
    this.addonRegistry.syncState(this.settings.enabledAddons);
    applyWorkspaceSettingsToDocument(this.settings);
    this.applyChromeSettings();
    this.syncAllUi();
    this.markDirty();
    this.showToast('Workspace reset to defaults');
  }

  private applyChromeSettings(): void {
    this.root.classList.toggle('cf-tool-labels', this.settings.showToolLabels);
    this.minimap.setVisible(this.settings.showMinimap);
    this.resizeCanvas();
  }

  private toggleSnapToGrid(): void {
    this.updateWorkspaceSettings({ snapToGrid: !this.settings.snapToGrid });
    this.showToast(
      this.settings.snapToGrid
        ? `Snap-to-Grid ON (${this.settings.gridSize}px)`
        : 'Snap-to-Grid OFF'
    );
  }

  private toggleZenMode(force?: boolean): void {
    this.zenMode = force !== undefined ? force : !this.zenMode;
    this.root.classList.toggle('cf-zen', this.zenMode);
    if (this.zenMode && this.addonsDrawer.isOpen) {
      this.addonsDrawer.close();
      this.addonsBtn.classList.remove('active');
    }
    this.syncTopControls();
    window.requestAnimationFrame(() => this.resizeCanvas());
    if (this.zenMode) {
      this.showToast('Zen Presenter Mode — press F or Esc to restore chrome');
    }
  }

  private handleToggleAddon(id: AddonId, enabled: boolean): void {
    if (enabled) this.addonRegistry.enable(id);
    else {
      this.addonRegistry.disable(id);
      if (id === 'scientific-calculator' || id === 'classroom-timer' || id === 'live-poll') {
        this.widgets.closeWidget(id);
      }
    }
    this.updateWorkspaceSettings({ enabledAddons: this.addonRegistry.exportState() });
  }

  private getViewportWorldCenter(): Point {
    return screenToWorld(this.width / 2, this.height / 2, this.activeSlide.camera);
  }

  private plotExpressionFromCalculator(expr: string): void {
    const parsed = parseExpression(expr);
    if (!parsed.ok) {
      this.showToast(`Cannot plot: ${parsed.error}`);
      return;
    }
    // If a Graph card is selected, append curve to it; otherwise spawn a fresh Graph card
    const selectedGraph = this.activeSlide.elements.find(
      (el): el is GraphElement => el.type === 'graph' && this.selectedIds.has(el.id)
    );
    if (selectedGraph) {
      const color = GRAPH_COLORS[selectedGraph.functions.length % GRAPH_COLORS.length]!;
      selectedGraph.functions.push({
        id: generateId('fn'),
        expression: expr,
        color,
        visible: true,
        label: expr
      });
      this.commitHistory();
      this.renderInspector();
      this.markDirty();
      this.showToast(`Plotted "${expr}" on selected graph`);
      return;
    }

    const center = this.getViewportWorldCenter();
    const graph = createPlottedGraphFromExpression(expr, center.x, center.y);
    this.activeSlide.elements.push(graph);
    this.selectedIds = new Set([graph.id]);
    this.commitHistory();
    this.setTool('select');
    this.renderPlaybackBar();
    this.showToast(`Plotted f(x) = ${expr} on board`);
  }

  private stampFormulaToBoard(stamp: FormulaStamp): void {
    const center = this.getViewportWorldCenter();
    const el = createFormulaStampElement(stamp, center.x, center.y, this.settings.theme);
    this.activeSlide.elements.push(el);
    this.selectedIds = new Set([el.id]);
    this.commitHistory();
    this.setTool('select');
    this.renderPlaybackBar();
    this.showToast(`Stamped "${stamp.name}" formula`);
  }

  private stampChartToBoard(title: string, rowsText: string): void {
    const center = this.getViewportWorldCenter();
    const el = createBarChartElement(title, rowsText, center.x, center.y, this.settings.accentColor);
    this.activeSlide.elements.push(el);
    this.selectedIds = new Set([el.id]);
    this.commitHistory();
    this.setTool('select');
    this.renderPlaybackBar();
    this.showToast(`Stamped "${el.title}" bar chart`);
  }

  private stampTableToBoard(title: string, rowsText: string): void {
    const center = this.getViewportWorldCenter();
    const el = createDataTableElement(title, rowsText, center.x, center.y, this.settings.accentColor);
    this.activeSlide.elements.push(el);
    this.selectedIds = new Set([el.id]);
    this.commitHistory();
    this.setTool('select');
    this.renderPlaybackBar();
    this.showToast(`Stamped "${el.title}" data table`);
  }

  private stampStencilToBoard(preset: StencilPresetId): void {
    const center = this.getViewportWorldCenter();
    const created = createStencilElements(preset, center.x, center.y, this.settings.theme);
    this.activeSlide.elements.push(...created);
    this.selectedIds = new Set(created.map((e) => e.id));
    this.commitHistory();
    this.setTool('select');
    this.renderPlaybackBar();
    const meta = STENCIL_PRESETS.find((s) => s.id === preset);
    this.showToast(`Stamped ${meta?.name ?? preset} (${created.length} item${created.length > 1 ? 's' : ''})`);
  }

  private stampPollChartToBoard(question: string, counts: Record<'A' | 'B' | 'C' | 'D', number>): void {
    const rows = `A, ${counts.A}\nB, ${counts.B}\nC, ${counts.C}\nD, ${counts.D}`;
    this.stampChartToBoard(question || 'Live Class Poll Results', rows);
  }

  private openCommandPalette(): void {
    this.commandPalette.open(this.buildCommandItems());
  }

  private buildCommandItems(): CommandItem[] {
    const items: CommandItem[] = [];

    // Tools
    for (const tool of TOOLS) {
      items.push({
        id: `tool:${tool.id}`,
        title: `Tool: ${tool.label}`,
        category: 'Tool',
        keywords: `${tool.id} draw`,
        shortcut: tool.key,
        run: () => this.setTool(tool.id)
      });
    }

    // 5 Board Themes
    for (const t of BOARD_THEMES) {
      items.push({
        id: `theme:${t.id}`,
        title: `Theme: ${t.name}`,
        category: 'Theme',
        keywords: `${t.tagline} dark light color board`,
        run: () => {
          this.updateWorkspaceSettings({ theme: t.id, accentColor: t.defaultAccent });
          this.showToast(`Theme switched to ${t.name}`);
        }
      });
    }

    // Add-On Widgets & Drawers
    if (this.addonRegistry.isEnabled('scientific-calculator')) {
      items.push({
        id: 'addon:calc',
        title: 'Launch Scientific & Graphing Calculator',
        category: 'Add-On',
        keywords: 'calculator math plot sin cos sqrt',
        run: () => this.widgets.toggleWidget('scientific-calculator')
      });
    }
    if (this.addonRegistry.isEnabled('classroom-timer')) {
      items.push({
        id: 'addon:timer',
        title: 'Launch Classroom Timer & Stopwatch',
        category: 'Add-On',
        keywords: 'countdown clock drill chime',
        run: () => this.widgets.toggleWidget('classroom-timer')
      });
    }
    if (this.addonRegistry.isEnabled('live-poll')) {
      items.push({
        id: 'addon:poll',
        title: 'Launch Live Class Poll / Exit Ticket',
        category: 'Add-On',
        keywords: 'vote quiz abcd exit ticket',
        run: () => this.widgets.toggleWidget('live-poll')
      });
    }
    items.push(
      {
        id: 'addon:drawer',
        title: 'Open Modular Add-Ons Marketplace',
        category: 'Add-On',
        keywords: 'plugins extensions marketplace widgets',
        run: () => {
          this.addonsDrawer.open('marketplace');
          this.addonsBtn.classList.add('active');
        }
      },
      {
        id: 'addon:formulas',
        title: 'Open STEM Formula Stamp Pack',
        category: 'Add-On',
        keywords: 'calculus physics chemistry linear algebra statistics',
        run: () => {
          this.addonsDrawer.open('formulas');
          this.addonsBtn.classList.add('active');
        }
      },
      {
        id: 'addon:charts',
        title: 'Open Data Table & Bar Chart Builder',
        category: 'Add-On',
        keywords: 'csv chart table graph bar',
        run: () => {
          this.addonsDrawer.open('charts');
          this.addonsBtn.classList.add('active');
        }
      }
    );

    // Templates & Stencils
    for (const st of STENCIL_PRESETS) {
      items.push({
        id: `stencil:${st.id}`,
        title: `Insert ${st.name}`,
        category: 'Template',
        keywords: `${st.badge} ${st.description}`,
        run: () => this.stampStencilToBoard(st.id)
      });
    }

    // View & Workspace Controls
    items.push(
      {
        id: 'view:customize',
        title: 'Open Workspace Customisation Settings',
        category: 'View',
        keywords: 'settings theme accent grid smoothing font',
        run: () => this.customizeModal.open()
      },
      {
        id: 'view:zen',
        title: this.zenMode ? 'Exit Zen / Presenter Mode' : 'Enter Zen / Presenter Mode',
        category: 'View',
        keywords: 'fullscreen presentation hide chrome',
        shortcut: 'F',
        run: () => this.toggleZenMode()
      },
      {
        id: 'view:snap',
        title: this.settings.snapToGrid ? 'Disable Snap-to-Grid' : 'Enable Snap-to-Grid',
        category: 'View',
        keywords: 'grid align magnetic',
        shortcut: 'G',
        run: () => this.toggleSnapToGrid()
      },
      {
        id: 'view:minimap',
        title: this.settings.showMinimap ? 'Hide Minimap Navigator' : 'Show Minimap Navigator',
        category: 'View',
        keywords: 'map overview',
        run: () => this.updateWorkspaceSettings({ showMinimap: !this.settings.showMinimap })
      },
      {
        id: 'view:fit',
        title: 'Fit Slide to Viewport',
        category: 'View',
        shortcut: '0',
        run: () => this.fitSlideToViewport()
      },
      {
        id: 'view:ruler',
        title: 'Toggle Interactive Ruler',
        category: 'View',
        shortcut: '1',
        run: () => this.rulerBtn.click()
      },
      {
        id: 'view:protractor',
        title: 'Toggle Interactive Protractor',
        category: 'View',
        shortcut: '2',
        run: () => this.protractorBtn.click()
      },
      {
        id: 'canvas:lock',
        title: 'Lock / Unlock Selected Objects',
        category: 'Canvas',
        shortcut: 'L',
        run: () => this.toggleSelectionLock()
      },
      {
        id: 'canvas:fwd',
        title: 'Bring Selected Forward (1 Layer)',
        category: 'Canvas',
        shortcut: ']',
        run: () => this.reorderSelectedZ('forward')
      },
      {
        id: 'canvas:bwd',
        title: 'Send Selected Backward (1 Layer)',
        category: 'Canvas',
        shortcut: '[',
        run: () => this.reorderSelectedZ('backward')
      },
      {
        id: 'canvas:add-slide',
        title: 'Add New Blank Slide',
        category: 'Canvas',
        run: () => this.addSlide()
      },
      {
        id: 'canvas:sample',
        title: 'Load Sample Calculus & Algorithms Lesson',
        category: 'Canvas',
        run: () => this.loadSampleLesson()
      },
      {
        id: 'export:png',
        title: 'Export Current Slide as 2x PNG',
        category: 'Export',
        run: () => this.exportPng()
      },
      {
        id: 'export:svg',
        title: 'Export Current Slide as Vector SVG',
        category: 'Export',
        run: () => this.exportSvg()
      },
      {
        id: 'export:json',
        title: 'Save Lesson File (.json)',
        category: 'Export',
        run: () => this.exportJson()
      }
    );

    return items;
  }

  private loadSampleLesson(): void {
    this.stopPlaybackTimer();
    this.playbackStep = null;
    this.doc = createSampleLesson();
    this.doc.theme = this.settings.theme;
    this.strokeColor = THEME_PALETTES[this.settings.theme].defaultInk;
    this.selectedIds.clear();
    this.fitSlideToViewport();
    this.history.reset(this.doc);
    this.syncAllUi();
    this.scheduleSave();
    this.markDirty();
    this.showToast('Loaded Calculus & Algorithms Lesson Demo (3 slides)');
  }

  // Export & Import
  private exportSvg(): void {
    const svg = exportSlideToSvg(this.activeSlide, this.doc.theme, {
      maxElements: this.playbackStep ?? undefined
    });
    this.downloadBlob(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `${slugify(this.activeSlide.title)}.svg`
    );
    this.showToast('Exported crisp Vector SVG');
  }

  private exportPng(): void {
    const slide = this.activeSlide;
    const elements =
      this.playbackStep === null ? slide.elements : slide.elements.slice(0, this.playbackStep);
    const bounds = getSelectionBounds(elements) ?? { x: 0, y: 0, w: 1200, h: 720 };
    const pad = 48;
    const outW = Math.max(640, Math.min(4096, Math.round(bounds.w + pad * 2)));
    const outH = Math.max(400, Math.min(4096, Math.round(bounds.h + pad * 2)));
    const scale = 2;

    const off = document.createElement('canvas');
    off.width = outW * scale;
    off.height = outH * scale;
    const offCtx = off.getContext('2d');
    if (!offCtx) return;

    renderBoard(offCtx, {
      width: outW,
      height: outH,
      dpr: scale,
      theme: this.settings.theme,
      background: slide.background,
      camera: { x: -bounds.x + pad, y: -bounds.y + pad, zoom: 1 },
      elements,
      selectedIds: new Set(),
      draftElement: null,
      marqueeBounds: null,
      activeAnchor: null,
      showAllAnchors: false,
      laserTrail: [],
      now: performance.now(),
      geometry: {
        ruler: { ...this.geometry.ruler, visible: false },
        protractor: { ...this.geometry.protractor, visible: false }
      },
      editingElementId: null,
      exportMode: true,
      gridSize: this.settings.gridSize,
      accentColor: this.settings.accentColor,
      fontStyle: this.settings.fontStyle,
      strokeSmoothing: this.settings.strokeSmoothing
    });

    off.toBlob((blob) => {
      if (!blob) return;
      this.downloadBlob(blob, `${slugify(slide.title)}.png`);
      this.showToast('Exported 2x High-DPI PNG');
    }, 'image/png');
  }

  private exportJson(): void {
    const json = serializeLesson(this.doc);
    this.downloadBlob(
      new Blob([json], { type: 'application/json;charset=utf-8' }),
      `${slugify(this.doc.title)}.chalkforge.json`
    );
    this.showToast('Saved Lesson JSON file');
  }

  private importJson(): void {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      const text = await file.text();
      const res = deserializeLesson(text);
      if (!res.ok) {
        this.showToast(`Import failed: ${res.error}`);
        return;
      }
      this.doc = res.doc;
      this.updateWorkspaceSettings({ theme: this.doc.theme });
      this.selectedIds.clear();
      this.playbackStep = null;
      this.fitSlideToViewport();
      this.history.reset(this.doc);
      this.syncAllUi();
      this.scheduleSave();
      this.markDirty();
      this.showToast(`Imported "${this.doc.title}" (${this.doc.slides.length} slides)`);
    });
    input.click();
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  private toggleShortcutsModal(): void {
    if (this.shortcutsModalEl) {
      this.shortcutsModalEl.remove();
      this.shortcutsModalEl = null;
      return;
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'cf-modal-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.toggleShortcutsModal();
    });

    const modal = document.createElement('div');
    modal.className = 'cf-modal cf-panel';
    modal.innerHTML = `
      <h2>ChalkForge Keyboard Shortcuts</h2>
      <div class="cf-shortcuts-grid">
        <div><span class="cf-kbd">Ctrl+K</span> Command Palette</div>
        <div><span class="cf-kbd">F</span> Zen / Presenter Mode</div>
        <div><span class="cf-kbd">G</span> Toggle Snap-to-Grid</div>
        <div><span class="cf-kbd">L</span> Lock / Unlock Selected</div>
        <div><span class="cf-kbd">[</span> / <span class="cf-kbd">]</span> Send Backward / Bring Forward</div>
        <div><span class="cf-kbd">V</span> Select &amp; Marquee Box</div>
        <div><span class="cf-kbd">P</span> Smooth Ink Pen</div>
        <div><span class="cf-kbd">H</span> Highlighter</div>
        <div><span class="cf-kbd">E</span> Stroke Eraser</div>
        <div><span class="cf-kbd">R</span> / <span class="cf-kbd">O</span> / <span class="cf-kbd">D</span> Shapes</div>
        <div><span class="cf-kbd">I</span> / <span class="cf-kbd">A</span> Line / Smart Arrow</div>
        <div><span class="cf-kbd">T</span> / <span class="cf-kbd">S</span> Text / Sticky Note</div>
        <div><span class="cf-kbd">M</span> / <span class="cf-kbd">N</span> Math Graph / Formula</div>
        <div><span class="cf-kbd">Q</span> Laser Pointer</div>
        <div><span class="cf-kbd">Space</span> + Drag Pan Canvas</div>
        <div><span class="cf-kbd">Ctrl+Z</span> / <span class="cf-kbd">Ctrl+Y</span> Undo / Redo</div>
        <div><span class="cf-kbd">Ctrl+C</span> / <span class="cf-kbd">V</span> / <span class="cf-kbd">D</span> Copy / Paste / Dup</div>
        <div><span class="cf-kbd">+</span> / <span class="cf-kbd">-</span> / <span class="cf-kbd">0</span> Zoom / Fit All</div>
        <div><span class="cf-kbd">PgUp</span> / <span class="cf-kbd">PgDn</span> Switch Slides</div>
        <div><span class="cf-kbd">1</span> / <span class="cf-kbd">2</span> Toggle Ruler / Protractor</div>
      </div>
    `;
    const closeBtn = this.makeButton('Close', '', () => this.toggleShortcutsModal());
    closeBtn.classList.add('cf-btn-primary');
    closeBtn.style.marginTop = '16px';
    modal.appendChild(closeBtn);
    backdrop.appendChild(modal);
    this.root.appendChild(backdrop);
    this.shortcutsModalEl = backdrop;
  }

  private syncAllUi(): void {
    this.titleInputEl.value = this.doc.title;
    this.syncTopControls();
    this.renderToolbar();
    this.renderInspector();
    this.renderSlidesBar();
    this.renderPlaybackBar();
    this.syncZoomLabel();
  }

  private syncTopControls(): void {
    this.undoBtn.disabled = !this.history.canUndo;
    this.redoBtn.disabled = !this.history.canRedo;
    this.bgSelectEl.value = this.activeSlide.background;
    this.snapBtn.classList.toggle('active', this.settings.snapToGrid);
    this.zenBtn.classList.toggle('active', this.zenMode);
    this.addonsBtn.classList.toggle('active', this.addonsDrawer.isOpen);
    this.rulerBtn.classList.toggle('active', this.geometry.ruler.visible);
    this.protractorBtn.classList.toggle('active', this.geometry.protractor.visible);
  }

  private syncZoomLabel(): void {
    this.zoomLabelEl.textContent = `${Math.round(this.activeSlide.camera.zoom * 100)}%`;
  }

  private scheduleSave(): void {
    if (this.saveTimeout !== null) window.clearTimeout(this.saveTimeout);
    this.saveTimeout = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, serializeLesson(this.doc));
      } catch {
        // ignore quota errors
      }
    }, 350);
  }

  private showToast(msg: string): void {
    if (this.toastTimeout !== null) {
      window.clearTimeout(this.toastTimeout);
      this.toastTimeout = null;
    }
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('visible');
    this.toastTimeout = window.setTimeout(() => {
      this.toastEl.classList.remove('visible');
      this.toastTimeout = null;
    }, 2800);
  }

  destroy(): void {
    window.cancelAnimationFrame(this.rafId);
    this.stopPlaybackTimer();
    this.stageResizeObserver?.disconnect();
    this.widgets?.destroy();
    this.commandPalette?.close();
    this.customizeModal?.close();
    this.addonsDrawer?.close();
    if (this.toastTimeout !== null) window.clearTimeout(this.toastTimeout);
  }
}

function normalizeRect(a: Point, b: Point): Bounds {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(b.x - a.x),
    h: Math.abs(b.y - a.y)
  };
}

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'chalkforge-slide'
  );
}

function cursorForHandle(h: ResizeHandle): string {
  switch (h) {
    case 'nw':
    case 'se':
      return 'nwse-resize';
    case 'ne':
    case 'sw':
      return 'nesw-resize';
    case 'n':
    case 's':
      return 'ns-resize';
    case 'e':
    case 'w':
      return 'ew-resize';
    case 'start':
    case 'end':
      return 'grab';
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return `rgba(94, 234, 212, ${alpha})`;
  const n = parseInt(m[1]!, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
