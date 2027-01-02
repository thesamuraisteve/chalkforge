import type {
  AnchorSide,
  BoardElement,
  Bounds,
  Camera,
  ConnectorElement,
  Point,
  ResizeHandle
} from '../types.ts';

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 4.0;

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export function screenToWorld(screenX: number, screenY: number, camera: Camera): Point {
  return {
    x: (screenX - camera.x) / camera.zoom,
    y: (screenY - camera.y) / camera.zoom
  };
}

export function worldToScreen(worldX: number, worldY: number, camera: Camera): Point {
  return {
    x: worldX * camera.zoom + camera.x,
    y: worldY * camera.zoom + camera.y
  };
}

/**
 * Exact cursor-centered zoom: keeps the world point under (screenX, screenY) stationary.
 */
export function zoomAtPoint(
  camera: Camera,
  screenX: number,
  screenY: number,
  targetZoom: number
): Camera {
  const newZoom = clampZoom(targetZoom);
  const worldBefore = screenToWorld(screenX, screenY, camera);
  return {
    x: screenX - worldBefore.x * newZoom,
    y: screenY - worldBefore.y * newZoom,
    zoom: newZoom
  };
}

/**
 * Computes a centered camera framing `bounds` inside the visible canvas viewport
 * with balanced breathing room on all sides.
 */
export function computeFitCamera(
  bounds: Bounds | null,
  viewportWidth: number,
  viewportHeight: number,
  options?: { paddingX?: number; paddingY?: number; maxZoom?: number; minZoom?: number }
): Camera {
  const w = Math.max(200, viewportWidth);
  const h = Math.max(160, viewportHeight);
  if (!bounds || bounds.w <= 0 || bounds.h <= 0) {
    return { x: 48, y: 40, zoom: 1 };
  }

  const padX = options?.paddingX ?? Math.max(36, Math.min(64, w * 0.055));
  const padY = options?.paddingY ?? Math.max(32, Math.min(56, h * 0.065));
  const maxZoom = options?.maxZoom ?? 1.15;
  const minZoom = options?.minZoom ?? 0.25;

  const availW = Math.max(120, w - padX * 2);
  const availH = Math.max(100, h - padY * 2);
  const rawZoom = Math.min(availW / bounds.w, availH / bounds.h);
  const zoom = clampZoom(Math.min(maxZoom, Math.max(minZoom, rawZoom)));

  const cx = bounds.x + bounds.w / 2;
  const cy = bounds.y + bounds.h / 2;

  return {
    x: w / 2 - cx * zoom,
    y: h / 2 - cy * zoom,
    zoom
  };
}

export function getElementBounds(el: BoardElement): Bounds {
  switch (el.type) {
    case 'stroke': {
      if (el.points.length === 0) return { x: 0, y: 0, w: 0, h: 0 };
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of el.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      const pad = Math.max(4, el.width * 0.75);
      return {
        x: minX - pad,
        y: minY - pad,
        w: Math.max(8, maxX - minX + pad * 2),
        h: Math.max(8, maxY - minY + pad * 2)
      };
    }
    case 'connector': {
      const minX = Math.min(el.x1, el.x2);
      const minY = Math.min(el.y1, el.y2);
      const maxX = Math.max(el.x1, el.x2);
      const maxY = Math.max(el.y1, el.y2);
      const pad = Math.max(6, el.strokeWidth * 2);
      return {
        x: minX - pad,
        y: minY - pad,
        w: Math.max(12, maxX - minX + pad * 2),
        h: Math.max(12, maxY - minY + pad * 2)
      };
    }
    case 'shape':
    case 'text':
    case 'sticky':
    case 'graph':
    case 'formula':
    case 'table':
    case 'chart':
    case 'code':
      return {
        x: el.w >= 0 ? el.x : el.x + el.w,
        y: el.h >= 0 ? el.y : el.y + el.h,
        w: Math.abs(el.w),
        h: Math.abs(el.h)
      };
  }
}

export function getSelectionBounds(elements: BoardElement[]): Bounds | null {
  if (elements.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const el of elements) {
    const b = getElementBounds(el);
    if (b.x < minX) minX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.x + b.w > maxX) maxX = b.x + b.w;
    if (b.y + b.h > maxY) maxY = b.y + b.h;
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

export function boundsIntersect(a: Bounds, b: Bounds): boolean {
  return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
}

export function pointToSegmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function hitTestElement(el: BoardElement, pt: Point, tolerance = 8): boolean {
  switch (el.type) {
    case 'stroke': {
      if (el.points.length === 0) return false;
      const b = getElementBounds(el);
      if (
        pt.x < b.x - tolerance ||
        pt.x > b.x + b.w + tolerance ||
        pt.y < b.y - tolerance ||
        pt.y > b.y + b.h + tolerance
      ) {
        return false;
      }
      const hitDist = Math.max(tolerance, el.width * 0.8 + 4);
      if (el.points.length === 1) {
        return Math.hypot(pt.x - el.points[0]!.x, pt.y - el.points[0]!.y) <= hitDist;
      }
      for (let i = 0; i < el.points.length - 1; i++) {
        if (pointToSegmentDistance(pt, el.points[i]!, el.points[i + 1]!) <= hitDist) {
          return true;
        }
      }
      return false;
    }
    case 'connector': {
      const hitDist = Math.max(tolerance, el.strokeWidth * 1.5 + 6);
      return pointToSegmentDistance(pt, { x: el.x1, y: el.y1 }, { x: el.x2, y: el.y2 }) <= hitDist;
    }
    case 'shape': {
      const b = getElementBounds(el);
      if (el.shape === 'ellipse') {
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        const rx = Math.max(1, b.w / 2 + tolerance * 0.5);
        const ry = Math.max(1, b.h / 2 + tolerance * 0.5);
        const norm = ((pt.x - cx) / rx) ** 2 + ((pt.y - cy) / ry) ** 2;
        return norm <= 1;
      }
      if (el.shape === 'diamond') {
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        const rx = Math.max(1, b.w / 2 + tolerance * 0.5);
        const ry = Math.max(1, b.h / 2 + tolerance * 0.5);
        return Math.abs(pt.x - cx) / rx + Math.abs(pt.y - cy) / ry <= 1;
      }
      return (
        pt.x >= b.x - tolerance * 0.4 &&
        pt.x <= b.x + b.w + tolerance * 0.4 &&
        pt.y >= b.y - tolerance * 0.4 &&
        pt.y <= b.y + b.h + tolerance * 0.4
      );
    }
    case 'text':
    case 'sticky':
    case 'graph':
    case 'formula':
    case 'table':
    case 'chart':
    case 'code': {
      const b = getElementBounds(el);
      return (
        pt.x >= b.x - tolerance * 0.3 &&
        pt.x <= b.x + b.w + tolerance * 0.3 &&
        pt.y >= b.y - tolerance * 0.3 &&
        pt.y <= b.y + b.h + tolerance * 0.3
      );
    }
  }
}

export interface AnchorPoint {
  elementId: string;
  side: AnchorSide;
  x: number;
  y: number;
}

export function getElementAnchors(el: BoardElement): AnchorPoint[] {
  if (el.type === 'stroke' || el.type === 'connector') return [];
  const b = getElementBounds(el);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  return [
    { elementId: el.id, side: 'top', x: cx, y: b.y },
    { elementId: el.id, side: 'right', x: b.x + b.w, y: cy },
    { elementId: el.id, side: 'bottom', x: cx, y: b.y + b.h },
    { elementId: el.id, side: 'left', x: b.x, y: cy }
  ];
}

export function getAnchorPosition(el: BoardElement, side: AnchorSide): Point {
  const b = getElementBounds(el);
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  switch (side) {
    case 'top':
      return { x: cx, y: b.y };
    case 'right':
      return { x: b.x + b.w, y: cy };
    case 'bottom':
      return { x: cx, y: b.y + b.h };
    case 'left':
      return { x: b.x, y: cy };
    case 'center':
      return { x: cx, y: cy };
  }
}

export function findNearestAnchor(
  elements: BoardElement[],
  pt: Point,
  snapRadius = 22,
  excludeId?: string
): AnchorPoint | null {
  let best: AnchorPoint | null = null;
  let bestDist = snapRadius;

  for (const el of elements) {
    if (el.id === excludeId) continue;
    const anchors = getElementAnchors(el);
    for (const a of anchors) {
      const d = Math.hypot(a.x - pt.x, a.y - pt.y);
      if (d < bestDist) {
        bestDist = d;
        best = a;
      }
    }
  }
  return best;
}

/**
 * Re-syncs connector endpoints attached to moved/resized elements.
 */
export function syncAttachedConnectors(elements: BoardElement[]): BoardElement[] {
  const byId = new Map<string, BoardElement>();
  for (const el of elements) byId.set(el.id, el);

  return elements.map((el) => {
    if (el.type !== 'connector') return el;
    let x1 = el.x1;
    let y1 = el.y1;
    let x2 = el.x2;
    let y2 = el.y2;
    let changed = false;

    if (el.startAnchor) {
      const target = byId.get(el.startAnchor.elementId);
      if (target) {
        const p = getAnchorPosition(target, el.startAnchor.side);
        if (p.x !== x1 || p.y !== y1) {
          x1 = p.x;
          y1 = p.y;
          changed = true;
        }
      }
    }
    if (el.endAnchor) {
      const target = byId.get(el.endAnchor.elementId);
      if (target) {
        const p = getAnchorPosition(target, el.endAnchor.side);
        if (p.x !== x2 || p.y !== y2) {
          x2 = p.x;
          y2 = p.y;
          changed = true;
        }
      }
    }

    return changed ? ({ ...el, x1, y1, x2, y2 } as ConnectorElement) : el;
  });
}

export function getResizeHandles(el: BoardElement): { handle: ResizeHandle; x: number; y: number }[] {
  if (el.type === 'connector') {
    return [
      { handle: 'start', x: el.x1, y: el.y1 },
      { handle: 'end', x: el.x2, y: el.y2 }
    ];
  }
  if (el.type === 'stroke') return [];
  const b = getElementBounds(el);
  const mx = b.x + b.w / 2;
  const my = b.y + b.h / 2;
  return [
    { handle: 'nw', x: b.x, y: b.y },
    { handle: 'n', x: mx, y: b.y },
    { handle: 'ne', x: b.x + b.w, y: b.y },
    { handle: 'e', x: b.x + b.w, y: my },
    { handle: 'se', x: b.x + b.w, y: b.y + b.h },
    { handle: 's', x: mx, y: b.y + b.h },
    { handle: 'sw', x: b.x, y: b.y + b.h },
    { handle: 'w', x: b.x, y: my }
  ];
}

export function hitTestResizeHandle(
  el: BoardElement,
  pt: Point,
  worldTolerance: number
): ResizeHandle | null {
  const handles = getResizeHandles(el);
  for (const h of handles) {
    if (Math.hypot(pt.x - h.x, pt.y - h.y) <= worldTolerance) {
      return h.handle;
    }
  }
  return null;
}

export function translateElement(
  el: BoardElement,
  dx: number,
  dy: number,
  movingIds?: ReadonlySet<string>
): BoardElement {
  switch (el.type) {
    case 'stroke':
      return {
        ...el,
        points: el.points.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }))
      };
    case 'connector': {
      const keepStart = Boolean(el.startAnchor && movingIds?.has(el.startAnchor.elementId));
      const keepEnd = Boolean(el.endAnchor && movingIds?.has(el.endAnchor.elementId));
      return {
        ...el,
        x1: el.x1 + dx,
        y1: el.y1 + dy,
        x2: el.x2 + dx,
        y2: el.y2 + dy,
        startAnchor: keepStart ? el.startAnchor : undefined,
        endAnchor: keepEnd ? el.endAnchor : undefined
      };
    }
    case 'shape':
    case 'text':
    case 'sticky':
    case 'graph':
    case 'formula':
    case 'table':
    case 'chart':
    case 'code':
      return { ...el, x: el.x + dx, y: el.y + dy };
  }
}

export function snapPointToRuler(
  world: Point,
  ruler: { x: number; y: number; angle: number; length: number },
  threshold = 16
): Point {
  const dx = world.x - ruler.x;
  const dy = world.y - ruler.y;
  const c = Math.cos(-ruler.angle);
  const s = Math.sin(-ruler.angle);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  if (lx >= -10 && lx <= ruler.length + 10 && Math.abs(ly) <= threshold) {
    const c2 = Math.cos(ruler.angle);
    const s2 = Math.sin(ruler.angle);
    return { x: ruler.x + lx * c2, y: ruler.y + lx * s2 };
  }
  return world;
}

export function resizeElementWithHandle(
  el: BoardElement,
  handle: ResizeHandle,
  worldPt: Point,
  minSize = 28
): BoardElement {
  if (el.type === 'connector') {
    if (handle === 'start') {
      return { ...el, x1: worldPt.x, y1: worldPt.y, startAnchor: undefined };
    }
    if (handle === 'end') {
      return { ...el, x2: worldPt.x, y2: worldPt.y, endAnchor: undefined };
    }
    return el;
  }

  if (el.type === 'stroke') return el;

  const minW =
    el.type === 'graph' || el.type === 'chart'
      ? 240
      : el.type === 'table' || el.type === 'code'
        ? 220
        : el.type === 'formula'
          ? 120
          : minSize;
  const minH =
    el.type === 'graph' || el.type === 'chart'
      ? 180
      : el.type === 'table' || el.type === 'code'
        ? 120
        : el.type === 'formula'
          ? 60
          : minSize;

  let left = el.x;
  let top = el.y;
  let right = el.x + el.w;
  let bottom = el.y + el.h;

  if (handle.includes('w')) left = Math.min(worldPt.x, right - minW);
  if (handle.includes('e')) right = Math.max(worldPt.x, left + minW);
  if (handle.includes('n')) top = Math.min(worldPt.y, bottom - minH);
  if (handle.includes('s')) bottom = Math.max(worldPt.y, top + minH);

  return {
    ...el,
    x: left,
    y: top,
    w: right - left,
    h: bottom - top
  };
}
