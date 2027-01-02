import {
  ACCENT_PRESETS,
  BOARD_THEMES,
  FONT_STYLE_META,
  GRID_SIZE_OPTIONS
} from '../core/workspace.ts';
import type { FontStyleMode, GridSizeOption, WorkspaceSettings } from '../types.ts';

export interface CustomizeModalCallbacks {
  getSettings: () => WorkspaceSettings;
  onUpdate: (patch: Partial<WorkspaceSettings>) => void;
  onResetDefaults: () => void;
}

export class CustomizeModal {
  private backdrop: HTMLDivElement | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly cb: CustomizeModalCallbacks
  ) {}

  get isOpen(): boolean {
    return this.backdrop !== null;
  }

  open(): void {
    this.close();

    const backdrop = document.createElement('div');
    backdrop.className = 'cf-modal-backdrop';
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    const modal = document.createElement('div');
    modal.className = 'cf-modal cf-customize-modal cf-panel';
    backdrop.appendChild(modal);
    this.root.appendChild(backdrop);
    this.backdrop = backdrop;

    this.renderContent(modal);
  }

  close(): void {
    if (this.backdrop) {
      this.backdrop.remove();
      this.backdrop = null;
    }
  }

  private renderContent(modal: HTMLDivElement): void {
    const settings = this.cb.getSettings();
    modal.innerHTML = '';

    // Header
    const head = document.createElement('div');
    head.className = 'cf-modal-head';
    head.innerHTML = `<div><h2>⚙ Workspace Customisation</h2><p class="cf-modal-sub">Personalise board themes, accent, grid snap, ink smoothing &amp; layout chrome.</p></div>`;
    const xBtn = document.createElement('button');
    xBtn.type = 'button';
    xBtn.className = 'cf-btn';
    xBtn.textContent = '✕';
    xBtn.addEventListener('click', () => this.close());
    head.appendChild(xBtn);
    modal.appendChild(head);

    // 1. 5 Classroom Board Themes
    const themeSec = document.createElement('section');
    themeSec.className = 'cf-cust-section';
    themeSec.innerHTML = `<div class="cf-label"><span>Classroom Board Theme</span><span>5 Presets</span></div>`;
    const themeGrid = document.createElement('div');
    themeGrid.className = 'cf-theme-grid';

    for (const t of BOARD_THEMES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `cf-theme-card${settings.theme === t.id ? ' active' : ''}`;
      card.innerHTML = `
        <div class="cf-theme-preview" style="background:${t.swatchBg}; border-color:${t.swatchAccent}55">
          <span class="cf-theme-dot" style="background:${t.swatchAccent}"></span>
          <span class="cf-theme-line" style="background:${t.swatchInk}"></span>
          <span class="cf-theme-line short" style="background:${t.swatchInk}88"></span>
        </div>
        <div class="cf-theme-name">${t.name}</div>
        <div class="cf-theme-tag">${t.tagline}</div>
      `;
      card.addEventListener('click', () => {
        this.cb.onUpdate({ theme: t.id, accentColor: t.defaultAccent });
        this.renderContent(modal);
      });
      themeGrid.appendChild(card);
    }
    themeSec.appendChild(themeGrid);
    modal.appendChild(themeSec);

    // 2. Accent Color + Grid Size row
    const row2 = document.createElement('div');
    row2.className = 'cf-cust-two-col';

    // Accent Color
    const accentSec = document.createElement('section');
    accentSec.className = 'cf-cust-section';
    accentSec.innerHTML = `<div class="cf-label"><span>Accent Color</span><span class="cf-mono">${settings.accentColor}</span></div>`;
    const accentRow = document.createElement('div');
    accentRow.className = 'cf-swatches';
    for (const ap of ACCENT_PRESETS) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `cf-swatch${settings.accentColor.toLowerCase() === ap.hex.toLowerCase() ? ' active' : ''}`;
      sw.style.background = ap.hex;
      sw.title = ap.label;
      sw.addEventListener('click', () => {
        this.cb.onUpdate({ accentColor: ap.hex });
        this.renderContent(modal);
      });
      accentRow.appendChild(sw);
    }
    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.className = 'cf-color-input';
    colorInput.value = settings.accentColor;
    colorInput.title = 'Custom Accent Hex';
    colorInput.addEventListener('input', () => {
      this.cb.onUpdate({ accentColor: colorInput.value });
      const hexSpan = accentSec.querySelector('.cf-mono');
      if (hexSpan) hexSpan.textContent = colorInput.value;
    });
    accentRow.appendChild(colorInput);
    accentSec.appendChild(accentRow);
    row2.appendChild(accentSec);

    // Grid Size
    const gridSec = document.createElement('section');
    gridSec.className = 'cf-cust-section';
    gridSec.innerHTML = `<div class="cf-label"><span>Grid &amp; Snap Size</span><span>${settings.gridSize}px</span></div>`;
    const gridBtns = document.createElement('div');
    gridBtns.className = 'cf-seg-row';
    for (const sz of GRID_SIZE_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cf-btn${settings.gridSize === sz ? ' active' : ''}`;
      btn.textContent = `${sz}px`;
      btn.addEventListener('click', () => {
        this.cb.onUpdate({ gridSize: sz as GridSizeOption });
        this.renderContent(modal);
      });
      gridBtns.appendChild(btn);
    }
    gridSec.appendChild(gridBtns);
    row2.appendChild(gridSec);
    modal.appendChild(row2);

    // 3. Stroke Smoothing + Typography
    const row3 = document.createElement('div');
    row3.className = 'cf-cust-two-col';

    const smoothSec = document.createElement('section');
    smoothSec.className = 'cf-cust-section';
    smoothSec.innerHTML = `<div class="cf-label"><span>Stroke Smoothing</span><span class="cf-mono">${settings.strokeSmoothing}%</span></div>`;
    const smoothRange = document.createElement('input');
    smoothRange.type = 'range';
    smoothRange.className = 'cf-range';
    smoothRange.min = '0';
    smoothRange.max = '100';
    smoothRange.step = '5';
    smoothRange.value = String(settings.strokeSmoothing);
    smoothRange.addEventListener('input', () => {
      const v = Number(smoothRange.value);
      this.cb.onUpdate({ strokeSmoothing: v });
      const sp = smoothSec.querySelector('.cf-mono');
      if (sp) sp.textContent = `${v}%`;
    });
    smoothSec.appendChild(smoothRange);
    row3.appendChild(smoothSec);

    const fontSec = document.createElement('section');
    fontSec.className = 'cf-cust-section';
    fontSec.innerHTML = `<div class="cf-label"><span>Default Typography</span></div>`;
    const fontBtns = document.createElement('div');
    fontBtns.className = 'cf-seg-row';
    (['sans', 'chalk', 'mono'] as FontStyleMode[]).forEach((mode) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cf-btn${settings.fontStyle === mode ? ' active' : ''}`;
      btn.textContent = FONT_STYLE_META[mode].label.split(' ')[0]!;
      btn.title = FONT_STYLE_META[mode].label;
      btn.addEventListener('click', () => {
        this.cb.onUpdate({ fontStyle: mode });
        this.renderContent(modal);
      });
      fontBtns.appendChild(btn);
    });
    fontSec.appendChild(fontBtns);
    row3.appendChild(fontSec);
    modal.appendChild(row3);

    // 4. Toggles
    const togglesSec = document.createElement('section');
    togglesSec.className = 'cf-cust-section';
    togglesSec.innerHTML = `<div class="cf-label"><span>Canvas Feel &amp; Chrome</span></div>`;
    const toggleGrid = document.createElement('div');
    toggleGrid.className = 'cf-toggle-grid';

    const makeToggle = (label: string, hint: string, checked: boolean, onChange: (val: boolean) => void) => {
      const wrap = document.createElement('label');
      wrap.className = 'cf-toggle-row';
      const info = document.createElement('div');
      info.innerHTML = `<div class="cf-toggle-title">${label}</div><div class="cf-toggle-hint">${hint}</div>`;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = checked;
      input.addEventListener('change', () => onChange(input.checked));
      wrap.appendChild(info);
      wrap.appendChild(input);
      return wrap;
    };

    toggleGrid.appendChild(
      makeToggle('Snap-to-Grid (G)', 'Snap dragged objects & shapes to grid', settings.snapToGrid, (v) =>
        this.cb.onUpdate({ snapToGrid: v })
      )
    );
    toggleGrid.appendChild(
      makeToggle('Smart Alignment Guides', 'Live cyan edge & center guides', settings.smartGuides, (v) =>
        this.cb.onUpdate({ smartGuides: v })
      )
    );
    toggleGrid.appendChild(
      makeToggle('Canvas Minimap', 'Collapsible bottom-right navigator', settings.showMinimap, (v) =>
        this.cb.onUpdate({ showMinimap: v })
      )
    );
    toggleGrid.appendChild(
      makeToggle('Show Tool Labels', 'Display text labels under left rail icons', settings.showToolLabels, (v) =>
        this.cb.onUpdate({ showToolLabels: v })
      )
    );

    togglesSec.appendChild(toggleGrid);
    modal.appendChild(togglesSec);

    // Footer actions
    const footer = document.createElement('div');
    footer.className = 'cf-modal-footer';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'cf-btn cf-btn-danger';
    resetBtn.textContent = '↺ Reset Workspace Defaults';
    resetBtn.addEventListener('click', () => {
      this.cb.onResetDefaults();
      this.renderContent(modal);
    });

    const credit = document.createElement('span');
    credit.className = 'cf-modal-credit';
    credit.textContent = 'Built by Steve (@thesamuraisteve)';

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'cf-btn cf-btn-primary';
    doneBtn.textContent = 'Done';
    doneBtn.addEventListener('click', () => this.close());

    footer.appendChild(resetBtn);
    footer.appendChild(credit);
    footer.appendChild(doneBtn);
    modal.appendChild(footer);
  }
}
