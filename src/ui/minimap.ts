import { THEME_PALETTES, type BoardElement, type Bounds, type Camera, type ThemeMode } from '../types.ts';
import { getElementBounds, getSelectionBounds } from '../engine/geometry.ts';

export interface MinimapRenderState {
  elements: BoardElement[];
  camera: Camera;
  viewportWidth: number;
  viewportHeight: number;
  theme: ThemeMode;
  accentColor: string;
}

export class MinimapNavigator {
  readonly el: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly bodyEl: HTMLDivElement;
  private collapsed = false;
  private dragging = false;

  private mapWorldBounds: Bounds = { x: -200, y: -150, w: 1400, h: 900 };
  private mapScale = 1;
  private mapOffsetX = 0;
  private mapOffsetY = 0;
  private lastState: MinimapRenderState | null = null;

  private readonly mapW = 196;
  private readonly mapH = 122;

  constructor(private readonly onJumpWorldCenter: (worldX: number, worldY: number) => void) {
    this.el = document.createElement('div');
    this.el.className = 'cf-minimap cf-panel';

    const header = document.createElement('div');
    header.className = 'cf-minimap-header';
    header.innerHTML = `<span class="cf-minimap-title">🗺 Map</span>`;

    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.className = 'cf-minimap-toggle';
    this.toggleBtn.title = 'Collapse / Expand Minimap';
    this.toggleBtn.textContent = '▾';
    this.toggleBtn.addEventListener('click', () => this.setCollapsed(!this.collapsed));
    header.appendChild(this.toggleBtn);

    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'cf-minimap-body';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'cf-minimap-canvas';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.mapW * dpr);
    this.canvas.height = Math.round(this.mapH * dpr);
    this.canvas.style.width = `${this.mapW}px`;
    this.canvas.style.height = `${this.mapH}px`;

    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Minimap canvas context unavailable');
    this.ctx = ctx;

    this.canvas.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.dragging = true;
      this.canvas.setPointerCapture(e.pointerId);
      this.jumpFromEvent(e);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      e.stopPropagation();
      this.jumpFromEvent(e);
    });
    this.canvas.addEventListener('pointerup', (e) => {
      if (this.dragging) {
        this.dragging = false;
        if (this.canvas.hasPointerCapture(e.pointerId)) {
          this.canvas.releasePointerCapture(e.pointerId);
        }
      }
    });

    this.bodyEl.appendChild(this.canvas);
    this.el.appendChild(header);
    this.el.appendChild(this.bodyEl);
  }

  setVisible(visible: boolean): void {
    this.el.style.display = visible ? 'flex' : 'none';
  }

  setCollapsed(collapsed: boolean): void {
    this.collapsed = collapsed;
    this.el.classList.toggle('collapsed', collapsed);
    this.toggleBtn.textContent = collapsed ? '▴' : '▾';
  }

  private jumpFromEvent(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = this.mapWorldBounds.x + (mx - this.mapOffsetX) / this.mapScale;
    const wy = this.mapWorldBounds.y + (my - this.mapOffsetY) / this.mapScale;
    this.onJumpWorldCenter(wx, wy);
  }

  render(state: MinimapRenderState): void {
    this.lastState = state;
    if (this.collapsed || this.el.style.display === 'none') return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ctx = this.ctx;
    const palette = THEME_PALETTES[state.theme];

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = palette.canvasBg;
    ctx.fillRect(0, 0, this.mapW, this.mapH);

    // Compute combined world bounding box of all elements + current viewport
    const viewLeft = -state.camera.x / state.camera.zoom;
    const viewTop = -state.camera.y / state.camera.zoom;
    const viewW = state.viewportWidth / state.camera.zoom;
    const viewH = state.viewportHeight / state.camera.zoom;

    const elemBounds = getSelectionBounds(state.elements);
    let minX = viewLeft;
    let minY = viewTop;
    let maxX = viewLeft + viewW;
    let maxY = viewTop + viewH;

    if (elemBounds) {
      minX = Math.min(minX, elemBounds.x);
      minY = Math.min(minY, elemBounds.y);
      maxX = Math.max(maxX, elemBounds.x + elemBounds.w);
      maxY = Math.max(maxY, elemBounds.y + elemBounds.h);
    }

    const pad = Math.max(120, Math.max(maxX - minX, maxY - minY) * 0.12);
    this.mapWorldBounds = {
      x: minX - pad,
      y: minY - pad,
      w: Math.max(300, maxX - minX + pad * 2),
      h: Math.max(200, maxY - minY + pad * 2)
    };

    const innerPad = 6;
    const availW = this.mapW - innerPad * 2;
    const availH = this.mapH - innerPad * 2;
    this.mapScale = Math.min(availW / this.mapWorldBounds.w, availH / this.mapWorldBounds.h);
    this.mapOffsetX = innerPad + (availW - this.mapWorldBounds.w * this.mapScale) / 2;
    this.mapOffsetY = innerPad + (availH - this.mapWorldBounds.h * this.mapScale) / 2;

    const toMapX = (wx: number) => this.mapOffsetX + (wx - this.mapWorldBounds.x) * this.mapScale;
    const toMapY = (wy: number) => this.mapOffsetY + (wy - this.mapWorldBounds.y) * this.mapScale;

    // Draw miniature elements
    for (const el of state.elements) {
      if (el.type === 'stroke') {
        if (el.points.length < 2) continue;
        ctx.strokeStyle = el.color;
        ctx.globalAlpha = el.tool === 'highlighter' ? 0.45 : 0.85;
        ctx.lineWidth = Math.max(1, el.width * this.mapScale);
        ctx.beginPath();
        el.points.forEach((pt, idx) => {
          const sx = toMapX(pt.x);
          const sy = toMapY(pt.y);
          if (idx === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else if (el.type === 'connector') {
        ctx.strokeStyle = el.strokeColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(toMapX(el.x1), toMapY(el.y1));
        ctx.lineTo(toMapX(el.x2), toMapY(el.y2));
        ctx.stroke();
      } else {
        const b = getElementBounds(el);
        const mx = toMapX(b.x);
        const my = toMapY(b.y);
        const mw = Math.max(3, b.w * this.mapScale);
        const mh = Math.max(3, b.h * this.mapScale);

        if (el.type === 'sticky') {
          ctx.fillStyle = el.color;
        } else if (el.type === 'graph' || el.type === 'chart' || el.type === 'table') {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
        } else if (el.type === 'code') {
          ctx.fillStyle = 'rgba(167, 139, 250, 0.65)';
        } else if (el.type === 'formula') {
          ctx.fillStyle = 'rgba(94, 234, 212, 0.55)';
        } else if (el.type === 'shape') {
          ctx.fillStyle = el.strokeColor;
          ctx.globalAlpha = 0.55;
        } else {
          ctx.fillStyle = palette.textMuted;
          ctx.globalAlpha = 0.7;
        }
        ctx.fillRect(mx, my, mw, mh);
        ctx.globalAlpha = 1;
      }
    }

    // Draw viewport rectangle
    const vx = toMapX(viewLeft);
    const vy = toMapY(viewTop);
    const vw = Math.max(10, viewW * this.mapScale);
    const vh = Math.max(8, viewH * this.mapScale);
    ctx.fillStyle = palette.isLight ? 'rgba(37, 99, 235, 0.12)' : 'rgba(56, 189, 248, 0.16)';
    ctx.strokeStyle = state.accentColor || palette.selectionColor;
    ctx.lineWidth = 1.6;
    ctx.fillRect(vx, vy, vw, vh);
    ctx.strokeRect(vx, vy, vw, vh);

    ctx.restore();
  }

  refresh(): void {
    if (this.lastState) this.render(this.lastState);
  }
}
