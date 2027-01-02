import {
  AddonRegistry,
  FORMULA_CATEGORIES,
  STEM_FORMULA_STAMPS,
  STENCIL_PRESETS,
  type FormulaCategory,
  type FormulaStamp,
  type StencilPresetId
} from '../core/addons.ts';
import type { AddonId } from '../types.ts';

export interface AddonsDrawerCallbacks {
  registry: AddonRegistry;
  onToggleAddon: (id: AddonId, enabled: boolean) => void;
  onLaunchWidget: (id: 'scientific-calculator' | 'classroom-timer' | 'live-poll') => void;
  onStampFormula: (stamp: FormulaStamp) => void;
  onStampChart: (title: string, rowsText: string) => void;
  onStampTable: (title: string, rowsText: string) => void;
  onStampStencil: (preset: StencilPresetId) => void;
}

type DrawerTab = 'marketplace' | 'formulas' | 'charts' | 'stencils';

export class AddonsDrawer {
  private container: HTMLElement | null = null;
  private activeTab: DrawerTab = 'marketplace';
  private activeFormulaCat: FormulaCategory = 'Calculus';
  private chartTitle = 'Lab Quiz Scores';
  private chartRowsText = 'Group A, 84\nGroup B, 92\nGroup C, 76\nGroup D, 89';

  constructor(
    private readonly host: HTMLElement,
    private readonly cb: AddonsDrawerCallbacks
  ) {}

  get isOpen(): boolean {
    return this.container !== null;
  }

  open(tab?: DrawerTab): void {
    if (tab) this.activeTab = tab;
    if (!this.container) {
      const el = document.createElement('aside');
      el.className = 'cf-addons-drawer cf-panel';
      this.host.appendChild(el);
      this.container = el;
    }
    this.render();
  }

  close(): void {
    if (this.container) {
      this.container.remove();
      this.container = null;
    }
  }

  toggle(tab?: DrawerTab): void {
    if (this.isOpen && (!tab || tab === this.activeTab)) {
      this.close();
    } else {
      this.open(tab);
    }
  }

  render(): void {
    if (!this.container) return;
    this.container.innerHTML = '';

    const head = document.createElement('div');
    head.className = 'cf-drawer-head';
    head.innerHTML = `<div><strong>🧩 Classroom Add-Ons</strong><div class="cf-drawer-sub">Modular widgets &amp; 1-click board stamps</div></div>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cf-btn';
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => this.close());
    head.appendChild(closeBtn);
    this.container.appendChild(head);

    // Tabs
    const tabs = document.createElement('div');
    tabs.className = 'cf-drawer-tabs';
    const tabDefs: { id: DrawerTab; label: string; addonId?: AddonId }[] = [
      { id: 'marketplace', label: 'All (6)' },
      { id: 'formulas', label: '∑ Formulas', addonId: 'stem-formulas' },
      { id: 'charts', label: '📊 Data', addonId: 'data-chart-builder' },
      { id: 'stencils', label: '💻 Stencils', addonId: 'code-stencils' }
    ];
    for (const td of tabDefs) {
      const disabled = td.addonId ? !this.cb.registry.isEnabled(td.addonId) : false;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `cf-drawer-tab${this.activeTab === td.id ? ' active' : ''}`;
      btn.textContent = td.label;
      btn.disabled = disabled;
      btn.addEventListener('click', () => {
        this.activeTab = td.id;
        this.render();
      });
      tabs.appendChild(btn);
    }
    this.container.appendChild(tabs);

    const body = document.createElement('div');
    body.className = 'cf-drawer-body';

    if (this.activeTab === 'marketplace') {
      this.renderMarketplace(body);
    } else if (this.activeTab === 'formulas') {
      this.renderFormulaStamps(body);
    } else if (this.activeTab === 'charts') {
      this.renderChartBuilder(body);
    } else {
      this.renderStencils(body);
    }

    this.container.appendChild(body);
  }

  private renderMarketplace(body: HTMLDivElement): void {
    for (const addon of this.cb.registry.list()) {
      const enabled = this.cb.registry.isEnabled(addon.id);
      const card = document.createElement('div');
      card.className = `cf-addon-card${enabled ? '' : ' disabled'}`;

      const top = document.createElement('div');
      top.className = 'cf-addon-card-top';
      top.innerHTML = `<div class="cf-addon-title"><span>${addon.icon}</span><span>${addon.name}</span></div>`;

      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = enabled;
      toggle.title = enabled ? 'Disable Add-On' : 'Enable Add-On';
      toggle.addEventListener('change', () => {
        this.cb.onToggleAddon(addon.id, toggle.checked);
        this.render();
      });
      top.appendChild(toggle);
      card.appendChild(top);

      const desc = document.createElement('p');
      desc.className = 'cf-addon-desc';
      desc.textContent = addon.description;
      card.appendChild(desc);

      const foot = document.createElement('div');
      foot.className = 'cf-addon-foot';
      const pill = document.createElement('span');
      pill.className = 'cf-addon-cat';
      pill.textContent = `${addon.category} · ${addon.kind === 'widget' ? 'Widget' : 'Stamp Pack'}`;
      foot.appendChild(pill);

      const actionBtn = document.createElement('button');
      actionBtn.type = 'button';
      actionBtn.className = 'cf-btn cf-btn-primary';
      actionBtn.style.padding = '4px 10px';
      actionBtn.style.fontSize = '11.5px';
      actionBtn.disabled = !enabled;
      actionBtn.textContent = addon.kind === 'widget' ? 'Launch Widget' : 'Open Stamps →';
      actionBtn.addEventListener('click', () => {
        if (
          addon.id === 'scientific-calculator' ||
          addon.id === 'classroom-timer' ||
          addon.id === 'live-poll'
        ) {
          this.cb.onLaunchWidget(addon.id);
        } else if (addon.id === 'stem-formulas') {
          this.activeTab = 'formulas';
          this.render();
        } else if (addon.id === 'data-chart-builder') {
          this.activeTab = 'charts';
          this.render();
        } else if (addon.id === 'code-stencils') {
          this.activeTab = 'stencils';
          this.render();
        }
      });
      foot.appendChild(actionBtn);
      card.appendChild(foot);
      body.appendChild(card);
    }
  }

  private renderFormulaStamps(body: HTMLDivElement): void {
    const catRow = document.createElement('div');
    catRow.className = 'cf-chip-row';
    for (const cat of FORMULA_CATEGORIES) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `cf-chip${this.activeFormulaCat === cat ? ' active' : ''}`;
      chip.textContent = cat;
      chip.addEventListener('click', () => {
        this.activeFormulaCat = cat;
        this.render();
      });
      catRow.appendChild(chip);
    }
    body.appendChild(catRow);

    const list = document.createElement('div');
    list.className = 'cf-stamp-list';
    const items = STEM_FORMULA_STAMPS.filter((s) => s.category === this.activeFormulaCat);
    for (const stamp of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cf-stamp-card';
      btn.innerHTML = `
        <div class="cf-stamp-name"><span class="cf-fn-dot" style="background:${stamp.color}"></span>${stamp.name}</div>
        <div class="cf-stamp-src cf-mono">${escapeHtml(stamp.source)}</div>
      `;
      btn.addEventListener('click', () => this.cb.onStampFormula(stamp));
      list.appendChild(btn);
    }
    body.appendChild(list);
  }

  private renderChartBuilder(body: HTMLDivElement): void {
    const wrap = document.createElement('div');
    wrap.className = 'cf-builder-form';

    const titleLbl = document.createElement('div');
    titleLbl.className = 'cf-label';
    titleLbl.innerHTML = `<span>Title</span>`;
    const titleInp = document.createElement('input');
    titleInp.className = 'cf-input';
    titleInp.value = this.chartTitle;
    titleInp.placeholder = 'Chart or Table title...';
    titleInp.addEventListener('input', () => {
      this.chartTitle = titleInp.value;
    });

    const rowsLbl = document.createElement('div');
    rowsLbl.className = 'cf-label';
    rowsLbl.innerHTML = `<span>Rows (Label, Value)</span><span>CSV</span>`;
    const rowsTa = document.createElement('textarea');
    rowsTa.className = 'cf-textarea cf-mono';
    rowsTa.rows = 6;
    rowsTa.value = this.chartRowsText;
    rowsTa.placeholder = 'Label A, 42\nLabel B, 68';
    rowsTa.addEventListener('input', () => {
      this.chartRowsText = rowsTa.value;
    });

    // Quick sample datasets
    const presetRow = document.createElement('div');
    presetRow.className = 'cf-chip-row';
    const presets: [string, string, string][] = [
      ['Quiz Scores', 'Lab Quiz Scores', 'Group A, 84\nGroup B, 92\nGroup C, 76\nGroup D, 89'],
      ['Big-O Ops', 'Operations at n=32', 'O(1), 1\nO(log n), 5\nO(n), 32\nO(n log n), 160'],
      ['Lab Table', 'Ohm Law Trials', 'Trial, Voltage (V), Current (A)\n1, 3.0, 0.30\n2, 6.0, 0.61\n3, 9.0, 0.90']
    ];
    for (const [label, title, data] of presets) {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'cf-chip';
      pBtn.textContent = label;
      pBtn.addEventListener('click', () => {
        this.chartTitle = title;
        this.chartRowsText = data;
        titleInp.value = title;
        rowsTa.value = data;
      });
      presetRow.appendChild(pBtn);
    }

    const btnRow = document.createElement('div');
    btnRow.className = 'cf-btn-row-equal';
    btnRow.style.display = 'grid';
    btnRow.style.gridTemplateColumns = '1fr 1fr';
    btnRow.style.gap = '6px';

    const barBtn = document.createElement('button');
    barBtn.type = 'button';
    barBtn.className = 'cf-btn cf-btn-primary';
    barBtn.textContent = '📊 Stamp Bar Chart';
    barBtn.addEventListener('click', () => this.cb.onStampChart(this.chartTitle, this.chartRowsText));

    const tblBtn = document.createElement('button');
    tblBtn.type = 'button';
    tblBtn.className = 'cf-btn';
    tblBtn.style.borderColor = 'var(--cf-btn-border)';
    tblBtn.style.background = 'var(--cf-btn-bg)';
    tblBtn.textContent = '📋 Stamp Table';
    tblBtn.addEventListener('click', () => this.cb.onStampTable(this.chartTitle, this.chartRowsText));

    btnRow.appendChild(barBtn);
    btnRow.appendChild(tblBtn);

    wrap.appendChild(titleLbl);
    wrap.appendChild(titleInp);
    wrap.appendChild(presetRow);
    wrap.appendChild(rowsLbl);
    wrap.appendChild(rowsTa);
    wrap.appendChild(btnRow);
    body.appendChild(wrap);
  }

  private renderStencils(body: HTMLDivElement): void {
    const list = document.createElement('div');
    list.className = 'cf-stamp-list';
    for (const st of STENCIL_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cf-stamp-card';
      btn.innerHTML = `
        <div class="cf-stamp-name"><span>${st.name}</span><span class="cf-addon-cat">${st.badge}</span></div>
        <div class="cf-addon-desc" style="margin:0">${st.description}</div>
      `;
      btn.addEventListener('click', () => this.cb.onStampStencil(st.id));
      list.appendChild(btn);
    }
    body.appendChild(list);
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
