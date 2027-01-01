// Zero-Dependency Math & Formula Notation Parser + Canvas & SVG Renderer

export type FormulaNode =
  | { kind: 'row'; items: FormulaNode[] }
  | { kind: 'text'; value: string; italic?: boolean }
  | { kind: 'op'; value: string }
  | { kind: 'frac'; num: FormulaNode; den: FormulaNode }
  | { kind: 'sqrt'; body: FormulaNode; index?: FormulaNode }
  | { kind: 'script'; base: FormulaNode; sup?: FormulaNode; sub?: FormulaNode }
  | { kind: 'matrix'; rows: FormulaNode[][]; delim: 'none' | 'paren' | 'bracket' };

const SYMBOLS: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  iota: 'ι',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  upsilon: 'υ',
  phi: 'φ',
  varphi: 'ϕ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Xi: 'Ξ',
  Pi: 'Π',
  Sigma: 'Σ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',
  infty: '∞',
  int: '∫',
  iint: '∬',
  oint: '∮',
  sum: '∑',
  prod: '∏',
  partial: '∂',
  nabla: '∇',
  pm: '±',
  mp: '∓',
  times: '×',
  cdot: '·',
  div: '÷',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  equiv: '≡',
  sim: '∼',
  propto: '∝',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  Rightarrow: '⇒',
  Leftarrow: '⇐',
  leftrightarrow: '↔',
  Leftrightarrow: '⇔',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  subseteq: '⊆',
  cup: '∪',
  cap: '∩',
  forall: '∀',
  exists: '∃',
  neg: '¬',
  land: '∧',
  lor: '∨',
  angle: '∠',
  degree: '°',
  circ: '∘',
  dots: '…',
  ldots: '…',
  cdots: '⋯',
  quad: '  ',
  qquad: '    '
};

const KNOWN_FUNCS = new Set([
  'sin',
  'cos',
  'tan',
  'sec',
  'csc',
  'cot',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'log',
  'ln',
  'exp',
  'lim',
  'max',
  'min',
  'det',
  'mod'
]);

const BIG_OPS = new Set(['∫', '∬', '∮', '∑', '∏']);

export function parseFormula(source: string): FormulaNode {
  let idx = 0;
  const len = source.length;

  function skipSpaces(): void {
    while (idx < len && /\s/.test(source[idx]!)) idx++;
  }

  function parseGroupOrAtom(): FormulaNode {
    skipSpaces();
    if (idx >= len) return { kind: 'text', value: '' };
    if (source[idx] === '{') {
      idx++;
      const node = parseRow('}');
      if (idx < len && source[idx] === '}') idx++;
      return node;
    }
    return parseAtom();
  }

  function parseAtom(): FormulaNode {
    skipSpaces();
    if (idx >= len) return { kind: 'text', value: '' };
    const ch = source[idx]!;

    if (ch === '\\') {
      idx++;
      if (idx >= len) return { kind: 'text', value: '\\' };
      const first = source[idx]!;
      if (!/[a-zA-Z]/.test(first)) {
        idx++;
        if (first === ',' || first === ';' || first === ' ') {
          return { kind: 'text', value: ' ' };
        }
        return { kind: 'text', value: first };
      }

      const start = idx;
      while (idx < len && /[a-zA-Z]/.test(source[idx]!)) idx++;
      const cmd = source.slice(start, idx);

      if (cmd === 'frac') {
        const num = parseGroupOrAtom();
        const den = parseGroupOrAtom();
        return { kind: 'frac', num, den };
      }

      if (cmd === 'sqrt') {
        skipSpaces();
        let indexNode: FormulaNode | undefined;
        if (source[idx] === '[') {
          idx++;
          indexNode = parseRow(']');
          if (source[idx] === ']') idx++;
        }
        const body = parseGroupOrAtom();
        return indexNode ? { kind: 'sqrt', body, index: indexNode } : { kind: 'sqrt', body };
      }

      if (cmd === 'begin') {
        const envNode = parseGroupOrAtom();
        const envName = flattenPlainText(envNode).trim();
        const delim: 'none' | 'paren' | 'bracket' =
          envName === 'pmatrix' ? 'paren' : envName === 'bmatrix' ? 'bracket' : 'none';
        const endTag = `\\end{${envName}}`;
        const endPos = source.indexOf(endTag, idx);
        const bodyStr = endPos >= 0 ? source.slice(idx, endPos) : source.slice(idx);
        idx = endPos >= 0 ? endPos + endTag.length : len;
        const rawRows = bodyStr.split(/\\\\|\n/).map((r) => r.trim()).filter((r) => r.length > 0);
        const rows = rawRows.map((rowStr) =>
          rowStr.split('&').map((cell) => parseFormula(cell.trim()))
        );
        return { kind: 'matrix', rows: rows.length > 0 ? rows : [[{ kind: 'text', value: '' }]], delim };
      }

      if (cmd === 'text' || cmd === 'mathrm') {
        const inner = parseGroupOrAtom();
        return { kind: 'text', value: flattenPlainText(inner), italic: false };
      }

      if (cmd === 'left' || cmd === 'right') {
        skipSpaces();
        if (idx < len) {
          const d = source[idx]!;
          idx++;
          return { kind: 'text', value: d === '.' ? '' : d };
        }
        return { kind: 'text', value: '' };
      }

      if (KNOWN_FUNCS.has(cmd)) {
        return { kind: 'text', value: cmd, italic: false };
      }

      if (Object.prototype.hasOwnProperty.call(SYMBOLS, cmd)) {
        const sym = SYMBOLS[cmd]!;
        return BIG_OPS.has(sym) ? { kind: 'op', value: sym } : { kind: 'text', value: sym, italic: false };
      }

      return { kind: 'text', value: cmd, italic: false };
    }

    if (ch === '{') {
      idx++;
      const inner = parseRow('}');
      if (idx < len && source[idx] === '}') idx++;
      return inner;
    }

    if (/[=<>+\-*/,:]/.test(ch)) {
      idx++;
      const mapped = ch === '-' ? '−' : ch;
      return { kind: 'op', value: mapped };
    }

    if (/[0-9.]/.test(ch)) {
      const start = idx;
      while (idx < len && /[0-9.]/.test(source[idx]!)) idx++;
      return { kind: 'text', value: source.slice(start, idx), italic: false };
    }

    if (/[a-zA-Z]/.test(ch)) {
      // Check if it starts a multi-letter math word like sin/cos/log
      let end = idx;
      while (end < len && /[a-zA-Z]/.test(source[end]!)) end++;
      const word = source.slice(idx, end);
      if (KNOWN_FUNCS.has(word)) {
        idx = end;
        return { kind: 'text', value: word, italic: false };
      }
      idx++;
      return { kind: 'text', value: ch, italic: true };
    }

    idx++;
    return { kind: 'text', value: ch, italic: false };
  }

  function parseRow(stopChar?: string): FormulaNode {
    const items: FormulaNode[] = [];
    while (idx < len) {
      skipSpaces();
      if (idx >= len) break;
      if (stopChar && source[idx] === stopChar) break;

      let base = parseAtom();
      let sup: FormulaNode | undefined;
      let sub: FormulaNode | undefined;

      while (idx < len) {
        skipSpaces();
        if (source[idx] === '^') {
          idx++;
          sup = parseGroupOrAtom();
        } else if (source[idx] === '_') {
          idx++;
          sub = parseGroupOrAtom();
        } else {
          break;
        }
      }

      if (sup || sub) {
        base = { kind: 'script', base, sup, sub };
      }
      items.push(base);
    }

    if (items.length === 1) return items[0]!;
    return { kind: 'row', items };
  }

  return parseRow();
}

export function flattenPlainText(node: FormulaNode): string {
  switch (node.kind) {
    case 'text':
    case 'op':
      return node.value;
    case 'row':
      return node.items.map(flattenPlainText).join('');
    case 'frac':
      return `(${flattenPlainText(node.num)})/(${flattenPlainText(node.den)})`;
    case 'sqrt':
      return `√(${flattenPlainText(node.body)})`;
    case 'script':
      return `${flattenPlainText(node.base)}${node.sub ? `_${flattenPlainText(node.sub)}` : ''}${node.sup ? `^${flattenPlainText(node.sup)}` : ''}`;
    case 'matrix':
      return node.rows.map((r) => r.map(flattenPlainText).join(' ')).join('; ');
  }
}

export interface FormulaLayoutBox {
  width: number;
  ascent: number;
  descent: number;
}

const FONT_FAMILY = '"Cambria Math", "STIX Two Math", Georgia, "Times New Roman", serif';

function approxMeasure(text: string, fontSize: number, italic: boolean, ctx?: CanvasRenderingContext2D): number {
  if (ctx) {
    ctx.font = `${italic ? 'italic ' : ''}${fontSize}px ${FONT_FAMILY}`;
    return ctx.measureText(text).width;
  }
  return Math.max(fontSize * 0.45, text.length * fontSize * 0.56);
}

export function measureFormula(
  node: FormulaNode,
  fontSize: number,
  ctx?: CanvasRenderingContext2D
): FormulaLayoutBox {
  switch (node.kind) {
    case 'text': {
      const w = approxMeasure(node.value, fontSize, Boolean(node.italic), ctx);
      return { width: w, ascent: fontSize * 0.78, descent: fontSize * 0.24 };
    }
    case 'op': {
      const isBig = BIG_OPS.has(node.value);
      const sz = isBig ? fontSize * 1.45 : fontSize;
      const pad = isBig ? fontSize * 0.14 : fontSize * 0.24;
      const w = approxMeasure(node.value, sz, false, ctx) + pad * 2;
      return { width: w, ascent: sz * 0.76, descent: sz * 0.3 };
    }
    case 'row': {
      let width = 0;
      let ascent = fontSize * 0.7;
      let descent = fontSize * 0.22;
      for (const item of node.items) {
        const b = measureFormula(item, fontSize, ctx);
        width += b.width;
        ascent = Math.max(ascent, b.ascent);
        descent = Math.max(descent, b.descent);
      }
      return { width, ascent, descent };
    }
    case 'frac': {
      const childSize = Math.max(10, fontSize * 0.78);
      const numB = measureFormula(node.num, childSize, ctx);
      const denB = measureFormula(node.den, childSize, ctx);
      const padX = fontSize * 0.28;
      const width = Math.max(numB.width, denB.width) + padX * 2;
      const axis = fontSize * 0.28;
      const gap = fontSize * 0.14;
      const ascent = axis + gap + numB.ascent + numB.descent;
      const descent = Math.max(fontSize * 0.25, gap + denB.ascent + denB.descent - axis);
      return { width, ascent, descent };
    }
    case 'sqrt': {
      const bodyB = measureFormula(node.body, fontSize, ctx);
      const indexB = node.index ? measureFormula(node.index, Math.max(9, fontSize * 0.56), ctx) : null;
      const radicalW = Math.max(fontSize * 0.58, indexB ? indexB.width + fontSize * 0.35 : 0);
      return {
        width: radicalW + bodyB.width + fontSize * 0.16,
        ascent: bodyB.ascent + fontSize * 0.22,
        descent: bodyB.descent
      };
    }
    case 'script': {
      const baseB = measureFormula(node.base, fontSize, ctx);
      const subSize = Math.max(10, fontSize * 0.66);
      const supB = node.sup ? measureFormula(node.sup, subSize, ctx) : null;
      const subB = node.sub ? measureFormula(node.sub, subSize, ctx) : null;
      const scriptW = Math.max(supB?.width ?? 0, subB?.width ?? 0);
      const supShift = fontSize * 0.44;
      const subShift = fontSize * 0.26;
      return {
        width: baseB.width + scriptW + fontSize * 0.05,
        ascent: Math.max(baseB.ascent, supB ? supShift + supB.ascent : 0),
        descent: Math.max(baseB.descent, subB ? subShift + subB.descent : 0)
      };
    }
    case 'matrix': {
      const cellSize = fontSize * 0.88;
      const colWidths: number[] = [];
      const rowHeights: { ascent: number; descent: number }[] = [];
      for (const row of node.rows) {
        let rAsc = cellSize * 0.72;
        let rDesc = cellSize * 0.25;
        row.forEach((cell, cIdx) => {
          const b = measureFormula(cell, cellSize, ctx);
          colWidths[cIdx] = Math.max(colWidths[cIdx] ?? 0, b.width);
          rAsc = Math.max(rAsc, b.ascent);
          rDesc = Math.max(rDesc, b.descent);
        });
        rowHeights.push({ ascent: rAsc, descent: rDesc });
      }
      const colGap = fontSize * 0.55;
      const rowGap = fontSize * 0.26;
      const innerW =
        colWidths.reduce((s, w) => s + w, 0) + Math.max(0, colWidths.length - 1) * colGap;
      const totalH =
        rowHeights.reduce((s, r) => s + r.ascent + r.descent, 0) +
        Math.max(0, rowHeights.length - 1) * rowGap;
      const delimW = node.delim === 'none' ? fontSize * 0.2 : fontSize * 0.42;
      const axis = fontSize * 0.28;
      return {
        width: innerW + delimW * 2,
        ascent: totalH / 2 + axis,
        descent: Math.max(0, totalH / 2 - axis)
      };
    }
  }
}

export function renderFormulaToCanvas(
  ctx: CanvasRenderingContext2D,
  source: string,
  centerX: number,
  centerY: number,
  fontSize: number,
  color: string
): FormulaLayoutBox {
  const ast = parseFormula(source);
  const box = measureFormula(ast, fontSize, ctx);
  const startX = centerX - box.width / 2;
  const baselineY = centerY + (box.ascent - box.descent) / 2;

  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  drawNodeCanvas(ctx, ast, startX, baselineY, fontSize);
  ctx.restore();

  return box;
}

function drawNodeCanvas(
  ctx: CanvasRenderingContext2D,
  node: FormulaNode,
  x: number,
  baselineY: number,
  fontSize: number
): void {
  switch (node.kind) {
    case 'text': {
      ctx.font = `${node.italic ? 'italic ' : ''}${fontSize}px ${FONT_FAMILY}`;
      ctx.fillText(node.value, x, baselineY);
      return;
    }
    case 'op': {
      const isBig = BIG_OPS.has(node.value);
      const sz = isBig ? fontSize * 1.45 : fontSize;
      const pad = isBig ? fontSize * 0.14 : fontSize * 0.24;
      ctx.font = `${sz}px ${FONT_FAMILY}`;
      ctx.fillText(node.value, x + pad, baselineY + (isBig ? fontSize * 0.12 : 0));
      return;
    }
    case 'row': {
      let cx = x;
      for (const item of node.items) {
        drawNodeCanvas(ctx, item, cx, baselineY, fontSize);
        cx += measureFormula(item, fontSize, ctx).width;
      }
      return;
    }
    case 'frac': {
      const box = measureFormula(node, fontSize, ctx);
      const childSize = Math.max(10, fontSize * 0.78);
      const numB = measureFormula(node.num, childSize, ctx);
      const denB = measureFormula(node.den, childSize, ctx);
      const axisY = baselineY - fontSize * 0.28;
      const gap = fontSize * 0.14;

      const numX = x + (box.width - numB.width) / 2;
      const numBase = axisY - gap - numB.descent;
      drawNodeCanvas(ctx, node.num, numX, numBase, childSize);

      ctx.lineWidth = Math.max(1.2, fontSize * 0.06);
      ctx.beginPath();
      ctx.moveTo(x + fontSize * 0.1, axisY);
      ctx.lineTo(x + box.width - fontSize * 0.1, axisY);
      ctx.stroke();

      const denX = x + (box.width - denB.width) / 2;
      const denBase = axisY + gap + denB.ascent;
      drawNodeCanvas(ctx, node.den, denX, denBase, childSize);
      return;
    }
    case 'sqrt': {
      const bodyB = measureFormula(node.body, fontSize, ctx);
      const idxSize = Math.max(9, fontSize * 0.56);
      const indexB = node.index ? measureFormula(node.index, idxSize, ctx) : null;
      const radicalW = Math.max(fontSize * 0.58, indexB ? indexB.width + fontSize * 0.35 : 0);
      const topY = baselineY - bodyB.ascent - fontSize * 0.14;
      const botY = baselineY + bodyB.descent * 0.75;

      if (node.index && indexB) {
        drawNodeCanvas(ctx, node.index, x + fontSize * 0.05, baselineY - bodyB.ascent * 0.55, idxSize);
      }

      ctx.lineWidth = Math.max(1.2, fontSize * 0.065);
      ctx.beginPath();
      ctx.moveTo(x + radicalW - fontSize * 0.48, baselineY - fontSize * 0.22);
      ctx.lineTo(x + radicalW - fontSize * 0.34, baselineY - fontSize * 0.28);
      ctx.lineTo(x + radicalW - fontSize * 0.18, botY);
      ctx.lineTo(x + radicalW, topY);
      ctx.lineTo(x + radicalW + bodyB.width + fontSize * 0.12, topY);
      ctx.stroke();

      drawNodeCanvas(ctx, node.body, x + radicalW + fontSize * 0.04, baselineY, fontSize);
      return;
    }
    case 'script': {
      const baseB = measureFormula(node.base, fontSize, ctx);
      drawNodeCanvas(ctx, node.base, x, baselineY, fontSize);
      const subSize = Math.max(10, fontSize * 0.66);
      const sx = x + baseB.width + fontSize * 0.03;
      if (node.sup) {
        drawNodeCanvas(ctx, node.sup, sx, baselineY - fontSize * 0.44, subSize);
      }
      if (node.sub) {
        drawNodeCanvas(ctx, node.sub, sx, baselineY + fontSize * 0.26, subSize);
      }
      return;
    }
    case 'matrix': {
      const cellSize = fontSize * 0.88;
      const colWidths: number[] = [];
      const rowBoxes: { ascent: number; descent: number }[] = [];
      for (const row of node.rows) {
        let rAsc = cellSize * 0.72;
        let rDesc = cellSize * 0.25;
        row.forEach((cell, cIdx) => {
          const b = measureFormula(cell, cellSize, ctx);
          colWidths[cIdx] = Math.max(colWidths[cIdx] ?? 0, b.width);
          rAsc = Math.max(rAsc, b.ascent);
          rDesc = Math.max(rDesc, b.descent);
        });
        rowBoxes.push({ ascent: rAsc, descent: rDesc });
      }
      const box = measureFormula(node, fontSize, ctx);
      const colGap = fontSize * 0.55;
      const rowGap = fontSize * 0.26;
      const delimW = node.delim === 'none' ? fontSize * 0.2 : fontSize * 0.42;
      const topY = baselineY - box.ascent;
      const botY = baselineY + box.descent;

      if (node.delim === 'bracket') {
        const hook = fontSize * 0.22;
        ctx.lineWidth = Math.max(1.3, fontSize * 0.065);
        ctx.beginPath();
        ctx.moveTo(x + hook + 2, topY);
        ctx.lineTo(x + 2, topY);
        ctx.lineTo(x + 2, botY);
        ctx.lineTo(x + hook + 2, botY);
        ctx.moveTo(x + box.width - hook - 2, topY);
        ctx.lineTo(x + box.width - 2, topY);
        ctx.lineTo(x + box.width - 2, botY);
        ctx.lineTo(x + box.width - hook - 2, botY);
        ctx.stroke();
      } else if (node.delim === 'paren') {
        ctx.lineWidth = Math.max(1.3, fontSize * 0.065);
        const midY = (topY + botY) / 2;
        ctx.beginPath();
        ctx.moveTo(x + delimW * 0.8, topY);
        ctx.quadraticCurveTo(x, midY, x + delimW * 0.8, botY);
        ctx.moveTo(x + box.width - delimW * 0.8, topY);
        ctx.quadraticCurveTo(x + box.width, midY, x + box.width - delimW * 0.8, botY);
        ctx.stroke();
      }

      let curY = topY;
      node.rows.forEach((row, rIdx) => {
        const rb = rowBoxes[rIdx]!;
        const rBase = curY + rb.ascent;
        let curX = x + delimW;
        row.forEach((cell, cIdx) => {
          const cw = colWidths[cIdx] ?? 0;
          const cb = measureFormula(cell, cellSize, ctx);
          drawNodeCanvas(ctx, cell, curX + (cw - cb.width) / 2, rBase, cellSize);
          curX += cw + colGap;
        });
        curY += rb.ascent + rb.descent + rowGap;
      });
    }
  }
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderFormulaToSvg(
  source: string,
  centerX: number,
  centerY: number,
  fontSize: number,
  color: string
): string {
  const ast = parseFormula(source);
  const box = measureFormula(ast, fontSize);
  const startX = centerX - box.width / 2;
  const baselineY = centerY + (box.ascent - box.descent) / 2;
  const inner = drawNodeSvg(ast, startX, baselineY, fontSize, color);
  return `<g fill="${escapeXml(color)}" stroke="${escapeXml(color)}">${inner}</g>`;
}

function drawNodeSvg(
  node: FormulaNode,
  x: number,
  baselineY: number,
  fontSize: number,
  color: string
): string {
  switch (node.kind) {
    case 'text':
      return `<text x="${x.toFixed(1)}" y="${baselineY.toFixed(1)}" font-family="Cambria Math, Georgia, serif" font-size="${fontSize.toFixed(1)}" ${node.italic ? 'font-style="italic"' : ''} stroke="none">${escapeXml(node.value)}</text>`;
    case 'op': {
      const isBig = BIG_OPS.has(node.value);
      const sz = isBig ? fontSize * 1.45 : fontSize;
      const pad = isBig ? fontSize * 0.14 : fontSize * 0.24;
      const dy = isBig ? fontSize * 0.12 : 0;
      return `<text x="${(x + pad).toFixed(1)}" y="${(baselineY + dy).toFixed(1)}" font-family="Cambria Math, Georgia, serif" font-size="${sz.toFixed(1)}" stroke="none">${escapeXml(node.value)}</text>`;
    }
    case 'row': {
      let cx = x;
      const parts: string[] = [];
      for (const item of node.items) {
        parts.push(drawNodeSvg(item, cx, baselineY, fontSize, color));
        cx += measureFormula(item, fontSize).width;
      }
      return parts.join('');
    }
    case 'frac': {
      const box = measureFormula(node, fontSize);
      const childSize = Math.max(10, fontSize * 0.78);
      const numB = measureFormula(node.num, childSize);
      const denB = measureFormula(node.den, childSize);
      const axisY = baselineY - fontSize * 0.28;
      const gap = fontSize * 0.14;
      const numX = x + (box.width - numB.width) / 2;
      const denX = x + (box.width - denB.width) / 2;
      const lw = Math.max(1.2, fontSize * 0.06);
      return [
        drawNodeSvg(node.num, numX, axisY - gap - numB.descent, childSize, color),
        `<line x1="${(x + fontSize * 0.1).toFixed(1)}" y1="${axisY.toFixed(1)}" x2="${(x + box.width - fontSize * 0.1).toFixed(1)}" y2="${axisY.toFixed(1)}" stroke-width="${lw.toFixed(1)}" />`,
        drawNodeSvg(node.den, denX, axisY + gap + denB.ascent, childSize, color)
      ].join('');
    }
    case 'sqrt': {
      const bodyB = measureFormula(node.body, fontSize);
      const idxSize = Math.max(9, fontSize * 0.56);
      const indexB = node.index ? measureFormula(node.index, idxSize) : null;
      const radicalW = Math.max(fontSize * 0.58, indexB ? indexB.width + fontSize * 0.35 : 0);
      const topY = baselineY - bodyB.ascent - fontSize * 0.14;
      const botY = baselineY + bodyB.descent * 0.75;
      const lw = Math.max(1.2, fontSize * 0.065);
      const d = `M ${(x + radicalW - fontSize * 0.48).toFixed(1)} ${(baselineY - fontSize * 0.22).toFixed(1)} L ${(x + radicalW - fontSize * 0.34).toFixed(1)} ${(baselineY - fontSize * 0.28).toFixed(1)} L ${(x + radicalW - fontSize * 0.18).toFixed(1)} ${botY.toFixed(1)} L ${(x + radicalW).toFixed(1)} ${topY.toFixed(1)} L ${(x + radicalW + bodyB.width + fontSize * 0.12).toFixed(1)} ${topY.toFixed(1)}`;
      return [
        node.index ? drawNodeSvg(node.index, x + fontSize * 0.05, baselineY - bodyB.ascent * 0.55, idxSize, color) : '',
        `<path d="${d}" fill="none" stroke-width="${lw.toFixed(1)}" />`,
        drawNodeSvg(node.body, x + radicalW + fontSize * 0.04, baselineY, fontSize, color)
      ].join('');
    }
    case 'script': {
      const baseB = measureFormula(node.base, fontSize);
      const subSize = Math.max(10, fontSize * 0.66);
      const sx = x + baseB.width + fontSize * 0.03;
      return [
        drawNodeSvg(node.base, x, baselineY, fontSize, color),
        node.sup ? drawNodeSvg(node.sup, sx, baselineY - fontSize * 0.44, subSize, color) : '',
        node.sub ? drawNodeSvg(node.sub, sx, baselineY + fontSize * 0.26, subSize, color) : ''
      ].join('');
    }
    case 'matrix': {
      const cellSize = fontSize * 0.88;
      const colWidths: number[] = [];
      const rowBoxes: { ascent: number; descent: number }[] = [];
      for (const row of node.rows) {
        let rAsc = cellSize * 0.72;
        let rDesc = cellSize * 0.25;
        row.forEach((cell, cIdx) => {
          const b = measureFormula(cell, cellSize);
          colWidths[cIdx] = Math.max(colWidths[cIdx] ?? 0, b.width);
          rAsc = Math.max(rAsc, b.ascent);
          rDesc = Math.max(rDesc, b.descent);
        });
        rowBoxes.push({ ascent: rAsc, descent: rDesc });
      }
      const box = measureFormula(node, fontSize);
      const colGap = fontSize * 0.55;
      const rowGap = fontSize * 0.26;
      const delimW = node.delim === 'none' ? fontSize * 0.2 : fontSize * 0.42;
      const topY = baselineY - box.ascent;
      const botY = baselineY + box.descent;
      const lw = Math.max(1.3, fontSize * 0.065);
      const parts: string[] = [];

      if (node.delim === 'bracket') {
        const hook = fontSize * 0.22;
        parts.push(
          `<path d="M ${(x + hook + 2).toFixed(1)} ${topY.toFixed(1)} L ${(x + 2).toFixed(1)} ${topY.toFixed(1)} L ${(x + 2).toFixed(1)} ${botY.toFixed(1)} L ${(x + hook + 2).toFixed(1)} ${botY.toFixed(1)} M ${(x + box.width - hook - 2).toFixed(1)} ${topY.toFixed(1)} L ${(x + box.width - 2).toFixed(1)} ${topY.toFixed(1)} L ${(x + box.width - 2).toFixed(1)} ${botY.toFixed(1)} L ${(x + box.width - hook - 2).toFixed(1)} ${botY.toFixed(1)}" fill="none" stroke-width="${lw.toFixed(1)}" />`
        );
      } else if (node.delim === 'paren') {
        const midY = (topY + botY) / 2;
        parts.push(
          `<path d="M ${(x + delimW * 0.8).toFixed(1)} ${topY.toFixed(1)} Q ${x.toFixed(1)} ${midY.toFixed(1)} ${(x + delimW * 0.8).toFixed(1)} ${botY.toFixed(1)} M ${(x + box.width - delimW * 0.8).toFixed(1)} ${topY.toFixed(1)} Q ${(x + box.width).toFixed(1)} ${midY.toFixed(1)} ${(x + box.width - delimW * 0.8).toFixed(1)} ${botY.toFixed(1)}" fill="none" stroke-width="${lw.toFixed(1)}" />`
        );
      }

      let curY = topY;
      node.rows.forEach((row, rIdx) => {
        const rb = rowBoxes[rIdx]!;
        const rBase = curY + rb.ascent;
        let curX = x + delimW;
        row.forEach((cell, cIdx) => {
          const cw = colWidths[cIdx] ?? 0;
          const cb = measureFormula(cell, cellSize);
          parts.push(drawNodeSvg(cell, curX + (cw - cb.width) / 2, rBase, cellSize, color));
          curX += cw + colGap;
        });
        curY += rb.ascent + rb.descent + rowGap;
      });
      return parts.join('');
    }
  }
}
