import { describe, expect, it } from 'vitest';
import {
  flattenPlainText,
  measureFormula,
  parseFormula,
  renderFormulaToSvg
} from '../src/math/formula.ts';

describe('Zero-Dependency Math Formula Parser & Renderer', () => {
  it('parses fractions, radicals, superscripts, subscripts, and Greek letters', () => {
    const ast = parseFormula('x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}');
    expect(ast.kind).toBe('row');
    const text = flattenPlainText(ast);
    expect(text).toContain('±');
    expect(text).toContain('√');
    expect(text).toContain('b^2');
  });

  it('parses integrals, limits, and Greek/calculus operators cleanly', () => {
    const ast = parseFormula('\\int_a^b \\sin(\\theta)\\,d\\theta = \\Sigma_i \\alpha_i');
    const text = flattenPlainText(ast);
    expect(text).toContain('∫');
    expect(text).toContain('θ');
    expect(text).toContain('Σ');
    expect(text).toContain('α');
  });

  it('parses bracketed and parenthesized matrices', () => {
    const ast = parseFormula('\\begin{bmatrix} 1 & 0 \\\\ 0 & 1 \\end{bmatrix}');
    expect(ast.kind).toBe('matrix');
    if (ast.kind !== 'matrix') return;
    expect(ast.delim).toBe('bracket');
    expect(ast.rows.length).toBe(2);
    expect(ast.rows[0]!.length).toBe(2);
  });

  it('measures positive layout dimensions and renders valid escaped SVG markup', () => {
    const src = '\\frac{\\alpha + \\beta}{\\sqrt{n}} \\Rightarrow \\infty';
    const box = measureFormula(parseFormula(src), 24);
    expect(box.width).toBeGreaterThan(40);
    expect(box.ascent).toBeGreaterThan(10);

    const svg = renderFormulaToSvg(src, 150, 80, 24, '#5eead4');
    expect(svg).toContain('<g ');
    expect(svg).toContain('<line ');
    expect(svg).toContain('<path ');
    expect(svg).toContain('∞');
    expect(svg).toContain('⇒');
  });

  it('escapes XML-unsafe characters inside formula SVG output', () => {
    const svg = renderFormulaToSvg('a < b & c > d', 100, 50, 20, '#ffffff');
    expect(svg).toContain('&lt;');
    expect(svg).toContain('&amp;');
    expect(svg).toContain('&gt;');
  });
});
