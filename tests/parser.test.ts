import { describe, expect, it } from 'vitest';
import {
  compileExpression,
  evaluateAST,
  findIntersections,
  parseExpression,
  sampleFunction
} from '../src/math/parser.ts';

describe('Safe Recursive-Descent Math Expression Parser', () => {
  it('evaluates arithmetic operator precedence and parentheses accurately', () => {
    const res = compileExpression('2 + 3 * 4 - (10 / 2)');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.fn(0)).toBeCloseTo(9, 10);
  });

  it('handles right-associative exponentiation and unary minus precedence', () => {
    const p1 = compileExpression('2^3^2');
    const p2 = compileExpression('-x^2 + 4');
    const p3 = compileExpression('2^-3');
    expect(p1.ok && p2.ok && p3.ok).toBe(true);
    if (!p1.ok || !p2.ok || !p3.ok) return;

    expect(p1.fn(0)).toBeCloseTo(512, 10); // 2^(3^2) = 2^9
    expect(p2.fn(3)).toBeCloseTo(-5, 10); // -(3^2) + 4 = -5
    expect(p3.fn(0)).toBeCloseTo(0.125, 10);
  });

  it('supports implicit multiplication and optional y=/f(x)= prefixes', () => {
    const res = compileExpression('f(x) = 2x^2 + 3(x + 1) - 2sin(0)');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.fn(2)).toBeCloseTo(17, 10);
  });

  it('supports built-in STEM functions and constants (pi, e, tau, log2, ln, sqrt)', () => {
    const trig = compileExpression('sin(pi / 2) + cos(0) + ln(e^2) + log2(16) + sqrt(9)');
    expect(trig.ok).toBe(true);
    if (!trig.ok) return;
    expect(trig.fn(0)).toBeCloseTo(1 + 1 + 2 + 4 + 3, 10);
  });

  it('safely returns NaN on division by zero and out-of-domain inputs without throwing', () => {
    const div0 = compileExpression('1 / x');
    const sqNeg = compileExpression('sqrt(x)');
    const logNeg = compileExpression('ln(x)');
    expect(div0.ok && sqNeg.ok && logNeg.ok).toBe(true);
    if (!div0.ok || !sqNeg.ok || !logNeg.ok) return;

    expect(Number.isNaN(div0.fn(0))).toBe(true);
    expect(Number.isNaN(sqNeg.fn(-4))).toBe(true);
    expect(Number.isNaN(logNeg.fn(0))).toBe(true);
    expect(Number.isNaN(logNeg.fn(-2))).toBe(true);
  });

  it('rejects prototype pollution, unknown functions, and malformed syntax', () => {
    expect(parseExpression('constructor(1)').ok).toBe(false);
    expect(parseExpression('toString(1)').ok).toBe(false);
    expect(parseExpression('__proto__(x)').ok).toBe(false);
    expect(parseExpression('eval(1+1)').ok).toBe(false);
    expect(parseExpression('sin(1, 2)').ok).toBe(false);
    expect(parseExpression('(x + 1').ok).toBe(false);
    expect(parseExpression('').ok).toBe(false);
  });

  it('enforces max expression length and nesting depth guards', () => {
    const deep = '('.repeat(70) + 'x' + ')'.repeat(70);
    const deepRes = parseExpression(deep);
    expect(deepRes.ok).toBe(false);

    const huge = 'x + '.repeat(200) + '1';
    const hugeRes = parseExpression(huge);
    expect(hugeRes.ok).toBe(false);
  });

  it('splits asymptotic discontinuities when sampling 1/x across x = 0', () => {
    const res = compileExpression('1 / x');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const segments = sampleFunction(res.fn, -4, 4, 200, 10);
    expect(segments.length).toBeGreaterThanOrEqual(2);
  });

  it('locates curve intersections accurately via bisection refinement', () => {
    const a = compileExpression('x^2 - 2');
    const b = compileExpression('0');
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;

    const pts = findIntersections(a.fn, b.fn, -3, 3, 120);
    expect(pts.length).toBe(2);
    expect(pts[0]!.x).toBeCloseTo(-Math.SQRT2, 4);
    expect(pts[1]!.x).toBeCloseTo(Math.SQRT2, 4);
  });

  it('evaluates multi-variable AST bindings safely', () => {
    const parsed = parseExpression('a * x^2 + b * x + c');
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(evaluateAST(parsed.ast, { a: 2, b: -3, c: 5, x: 4 })).toBe(25);
  });
});
