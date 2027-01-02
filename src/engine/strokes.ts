import type { Point, StrokePoint } from '../types.ts';

export interface SmoothedSegment {
  x: number;
  y: number;
  width: number;
}

/**
 * Filter redundant points that are closer than minDistance in world space.
 */
export function filterPoints(points: StrokePoint[], minDistance = 1.5): StrokePoint[] {
  if (points.length <= 2) return points.slice();
  const result: StrokePoint[] = [points[0]!];
  let last = points[0]!;
  for (let i = 1; i < points.length - 1; i++) {
    const pt = points[i]!;
    if (Math.hypot(pt.x - last.x, pt.y - last.y) >= minDistance) {
      result.push(pt);
      last = pt;
    }
  }
  result.push(points[points.length - 1]!);
  return result;
}

/**
 * Applies optional iterative Chaikin corner smoothing based on smoothing intensity (0..100).
 */
export function smoothStrokePoints(points: StrokePoint[], smoothing = 60): StrokePoint[] {
  if (points.length <= 2 || smoothing <= 5) return points.slice();
  const passes = smoothing >= 75 ? 2 : 1;
  const weight = Math.min(0.32, (smoothing / 100) * 0.3);
  let cur = points.slice();

  for (let pass = 0; pass < passes; pass++) {
    const next: StrokePoint[] = [cur[0]!];
    for (let i = 1; i < cur.length - 1; i++) {
      const prev = cur[i - 1]!;
      const p = cur[i]!;
      const nxt = cur[i + 1]!;
      next.push({
        x: p.x * (1 - 2 * weight) + (prev.x + nxt.x) * weight,
        y: p.y * (1 - 2 * weight) + (prev.y + nxt.y) * weight,
        t: p.t,
        pressure: p.pressure
      });
    }
    next.push(cur[cur.length - 1]!);
    cur = next;
  }
  return cur;
}

/**
 * Catmull-Rom spline interpolation between control points for silky-smooth curves.
 */
export function catmullRomSpline(points: StrokePoint[], subdivisions = 4): StrokePoint[] {
  if (points.length <= 2) return points.slice();
  const out: StrokePoint[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;

    out.push(p1);
    const segLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const steps = segLen < 4 ? 1 : Math.min(subdivisions, Math.ceil(segLen / 5));

    for (let s = 1; s < steps; s++) {
      const u = s / steps;
      const u2 = u * u;
      const u3 = u2 * u;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * u +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * u2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * u3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * u +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * u2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * u3);
      const t = p1.t + (p2.t - p1.t) * u;
      const pr1 = p1.pressure ?? 0.5;
      const pr2 = p2.pressure ?? 0.5;
      out.push({ x, y, t, pressure: pr1 + (pr2 - pr1) * u });
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

/**
 * Computes velocity-sensitive variable stroke widths (faster stroke = slightly thinner ink,
 * slow deliberate stroke = fuller line, plus smooth start/end taper).
 */
export function computeStrokeWidths(
  points: StrokePoint[],
  baseWidth: number,
  variableWidth = true
): SmoothedSegment[] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    return [{ x: points[0]!.x, y: points[0]!.y, width: baseWidth }];
  }

  const minWidth = Math.max(0.8, baseWidth * 0.45);
  const maxWidth = baseWidth * 1.35;
  const result: SmoothedSegment[] = [];
  let smoothedW = baseWidth * 0.85;

  for (let i = 0; i < points.length; i++) {
    const cur = points[i]!;
    if (!variableWidth) {
      result.push({ x: cur.x, y: cur.y, width: baseWidth });
      continue;
    }

    let targetW = baseWidth;
    if (i > 0) {
      const prev = points[i - 1]!;
      const dist = Math.hypot(cur.x - prev.x, cur.y - prev.y);
      const dt = Math.max(1, cur.t - prev.t);
      const velocity = dist / dt; // px per ms

      // Velocity factor: 0 px/ms -> 1.25x, >= 2.5 px/ms -> 0.55x
      const speedNorm = Math.min(1, velocity / 2.2);
      const velFactor = 1.22 - speedNorm * 0.65;

      // Blend stylus pressure if explicitly supplied and non-default
      const pressureFactor =
        cur.pressure !== undefined && cur.pressure > 0 && cur.pressure !== 0.5
          ? 0.5 + cur.pressure * 0.9
          : 1;

      targetW = Math.min(maxWidth, Math.max(minWidth, baseWidth * velFactor * pressureFactor));
    }

    // Subtle start & end taper for natural calligraphy/chalk finish
    const taperCount = Math.min(4, Math.floor(points.length / 4));
    if (taperCount > 0) {
      if (i < taperCount) {
        const f = 0.65 + 0.35 * (i / taperCount);
        targetW *= f;
      } else if (i >= points.length - taperCount) {
        const rem = points.length - 1 - i;
        const f = 0.6 + 0.4 * (rem / taperCount);
        targetW *= f;
      }
    }

    // Exponential smoothing prevents jittery width spikes
    smoothedW = smoothedW * 0.72 + targetW * 0.28;
    result.push({ x: cur.x, y: cur.y, width: smoothedW });
  }

  return result;
}

/**
 * Builds a quadratic Bezier midpoint SVG path string for crisp vector export & highlighter strokes.
 */
export function pointsToSmoothSvgPath(points: Point[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0]!;
    return `M ${p.x.toFixed(2)} ${p.y.toFixed(2)} L ${(p.x + 0.1).toFixed(2)} ${p.y.toFixed(2)}`;
  }
  if (points.length === 2) {
    const a = points[0]!;
    const b = points[1]!;
    return `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} L ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
  }

  const parts: string[] = [`M ${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`];
  for (let i = 1; i < points.length - 1; i++) {
    const cur = points[i]!;
    const next = points[i + 1]!;
    const midX = (cur.x + next.x) * 0.5;
    const midY = (cur.y + next.y) * 0.5;
    parts.push(`Q ${cur.x.toFixed(2)} ${cur.y.toFixed(2)} ${midX.toFixed(2)} ${midY.toFixed(2)}`);
  }
  const last = points[points.length - 1]!;
  parts.push(`L ${last.x.toFixed(2)} ${last.y.toFixed(2)}`);
  return parts.join(' ');
}

/**
 * Builds a closed variable-width outline polygon path for pen strokes (used in SVG export and smooth ink).
 */
export function strokeToVariableOutlineSvgPath(segments: SmoothedSegment[]): string {
  if (segments.length === 0) return '';
  if (segments.length === 1) {
    const p = segments[0]!;
    const r = Math.max(0.5, p.width / 2);
    return `M ${(p.x - r).toFixed(2)} ${p.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(p.x + r).toFixed(2)} ${p.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 1 0 ${(p.x - r).toFixed(2)} ${p.y.toFixed(2)} Z`;
  }

  const leftSide: Point[] = [];
  const rightSide: Point[] = [];

  for (let i = 0; i < segments.length; i++) {
    const prev = segments[Math.max(0, i - 1)]!;
    const cur = segments[i]!;
    const next = segments[Math.min(segments.length - 1, i + 1)]!;

    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) {
      dx = 1;
      dy = 0;
    } else {
      dx /= len;
      dy /= len;
    }

    const nx = -dy;
    const ny = dx;
    const halfW = cur.width * 0.5;
    leftSide.push({ x: cur.x + nx * halfW, y: cur.y + ny * halfW });
    rightSide.push({ x: cur.x - nx * halfW, y: cur.y - ny * halfW });
  }

  const outline = [...leftSide, ...rightSide.reverse()];
  const parts: string[] = [`M ${outline[0]!.x.toFixed(2)} ${outline[0]!.y.toFixed(2)}`];
  for (let i = 1; i < outline.length; i++) {
    const p = outline[i]!;
    parts.push(`L ${p.x.toFixed(2)} ${p.y.toFixed(2)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}
