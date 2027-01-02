import type { AlignmentGuide, BoardElement, Bounds, Point } from '../types.ts';
import { boundsIntersect, getElementBounds } from '../engine/geometry.ts';

export type ZOrderAction = 'forward' | 'backward' | 'front' | 'back';

/**
 * Selects all elements whose bounding boxes intersect the marquee rectangle.
 * Supports additive (Shift) selection when existingIds is provided.
 */
export function selectElementsInMarquee(
  elements: BoardElement[],
  marqueeBounds: Bounds,
  existingIds?: ReadonlySet<string>,
  additive = false
): Set<string> {
  const next = new Set<string>(additive && existingIds ? existingIds : []);
  for (const el of elements) {
    if (boundsIntersect(marqueeBounds, getElementBounds(el))) {
      next.add(el.id);
    }
  }
  return next;
}

/**
 * Reorders selected elements in Z-order:
 * - 'front': move to top of stack
 * - 'back': move to bottom of stack
 * - 'forward': move up 1 layer (']')
 * - 'backward': move down 1 layer ('[')
 */
export function reorderElementsZ(
  elements: BoardElement[],
  selectedIds: ReadonlySet<string>,
  action: ZOrderAction
): BoardElement[] {
  if (selectedIds.size === 0 || elements.length <= 1) return elements.slice();

  if (action === 'front' || action === 'back') {
    const selected: BoardElement[] = [];
    const rest: BoardElement[] = [];
    for (const el of elements) {
      if (selectedIds.has(el.id)) selected.push(el);
      else rest.push(el);
    }
    return action === 'front' ? [...rest, ...selected] : [...selected, ...rest];
  }

  const next = elements.slice();
  if (action === 'forward') {
    // Walk from top-1 down to 0 so adjacent selected items shift together cleanly
    for (let i = next.length - 2; i >= 0; i--) {
      if (selectedIds.has(next[i]!.id) && !selectedIds.has(next[i + 1]!.id)) {
        const tmp = next[i]!;
        next[i] = next[i + 1]!;
        next[i + 1] = tmp;
      }
    }
    return next;
  }

  // 'backward': walk from 1 up to len-1
  for (let i = 1; i < next.length; i++) {
    if (selectedIds.has(next[i]!.id) && !selectedIds.has(next[i - 1]!.id)) {
      const tmp = next[i]!;
      next[i] = next[i - 1]!;
      next[i - 1] = tmp;
    }
  }
  return next;
}

/**
 * Toggles lock state for selected elements: if ANY selected element is unlocked, locks all selected;
 * otherwise unlocks all selected.
 */
export function toggleLockElements(
  elements: BoardElement[],
  selectedIds: ReadonlySet<string>
): { elements: BoardElement[]; locked: boolean } {
  const selected = elements.filter((el) => selectedIds.has(el.id));
  if (selected.length === 0) return { elements: elements.slice(), locked: false };

  const shouldLock = selected.some((el) => !el.locked);
  const updated = elements.map((el) =>
    selectedIds.has(el.id) ? ({ ...el, locked: shouldLock } as BoardElement) : el
  );
  return { elements: updated, locked: shouldLock };
}

/**
 * Snaps a scalar value to the nearest grid multiple.
 */
export function snapValueToGrid(value: number, gridSize: number): number {
  if (gridSize <= 0) return value;
  return Math.round(value / gridSize) * gridSize;
}

/**
 * Snaps a world point to the configured grid size.
 */
export function snapPointToGrid(pt: Point, gridSize: number): Point {
  return {
    x: snapValueToGrid(pt.x, gridSize),
    y: snapValueToGrid(pt.y, gridSize)
  };
}

export interface AlignmentSnapResult {
  dx: number;
  dy: number;
  guides: AlignmentGuide[];
}

/**
 * Computes smart alignment snapping (edges & centers against other board elements)
 * and optional snap-to-grid fallback when dragging elements.
 */
export function computeAlignmentSnap(
  movingBounds: Bounds,
  otherBounds: Bounds[],
  options: {
    threshold?: number;
    enableSmartGuides?: boolean;
    snapToGrid?: boolean;
    gridSize?: number;
  } = {}
): AlignmentSnapResult {
  const threshold = options.threshold ?? 7;
  const enableSmartGuides = options.enableSmartGuides ?? true;
  const snapToGrid = options.snapToGrid ?? false;
  const gridSize = options.gridSize ?? 32;

  let bestDx = 0;
  let bestDistX = threshold + 0.001;
  let matchedXPos: number | null = null;
  let xFrom = movingBounds.y;
  let xTo = movingBounds.y + movingBounds.h;

  let bestDy = 0;
  let bestDistY = threshold + 0.001;
  let matchedYPos: number | null = null;
  let yFrom = movingBounds.x;
  let yTo = movingBounds.x + movingBounds.w;

  const mLeft = movingBounds.x;
  const mCenterX = movingBounds.x + movingBounds.w / 2;
  const mRight = movingBounds.x + movingBounds.w;
  const mTop = movingBounds.y;
  const mCenterY = movingBounds.y + movingBounds.h / 2;
  const mBottom = movingBounds.y + movingBounds.h;

  if (enableSmartGuides) {
    const movingXAnchors = [mLeft, mCenterX, mRight];
    const movingYAnchors = [mTop, mCenterY, mBottom];

    for (const ob of otherBounds) {
      const targetXAnchors = [ob.x, ob.x + ob.w / 2, ob.x + ob.w];
      const targetYAnchors = [ob.y, ob.y + ob.h / 2, ob.y + ob.h];

      for (const mx of movingXAnchors) {
        for (const tx of targetXAnchors) {
          const diff = tx - mx;
          const dist = Math.abs(diff);
          if (dist < bestDistX) {
            bestDistX = dist;
            bestDx = diff;
            matchedXPos = tx;
            xFrom = Math.min(mTop, ob.y) - 18;
            xTo = Math.max(mBottom, ob.y + ob.h) + 18;
          }
        }
      }

      for (const my of movingYAnchors) {
        for (const ty of targetYAnchors) {
          const diff = ty - my;
          const dist = Math.abs(diff);
          if (dist < bestDistY) {
            bestDistY = dist;
            bestDy = diff;
            matchedYPos = ty;
            yFrom = Math.min(mLeft, ob.x) - 18;
            yTo = Math.max(mRight, ob.x + ob.w) + 18;
          }
        }
      }
    }
  }

  const guides: AlignmentGuide[] = [];
  if (matchedXPos !== null) {
    guides.push({
      orientation: 'vertical',
      pos: matchedXPos,
      from: xFrom + bestDy,
      to: xTo + bestDy
    });
  } else if (snapToGrid && gridSize > 0) {
    bestDx = snapValueToGrid(mLeft, gridSize) - mLeft;
  }

  if (matchedYPos !== null) {
    guides.push({
      orientation: 'horizontal',
      pos: matchedYPos,
      from: yFrom + bestDx,
      to: yTo + bestDx
    });
  } else if (snapToGrid && gridSize > 0) {
    bestDy = snapValueToGrid(mTop, gridSize) - mTop;
  }

  return { dx: bestDx, dy: bestDy, guides };
}
