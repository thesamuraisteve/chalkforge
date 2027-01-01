// Safe Recursive-Descent Math Expression Parser & Evaluator (ZERO eval / new Function)

export type TokenType = 'number' | 'ident' | 'op' | 'lparen' | 'rparen' | 'comma' | 'eof';

export interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

export type MathNode =
  | { kind: 'number'; value: number }
  | { kind: 'variable'; name: string }
  | { kind: 'unary'; op: '+' | '-'; expr: MathNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^' | '%'; left: MathNode; right: MathNode }
  | { kind: 'call'; name: string; args: MathNode[] };

export interface ParseResult {
  ok: true;
  ast: MathNode;
}

export interface ParseFailure {
  ok: false;
  error: string;
  pos: number;
}

export type MathParseOutcome = ParseResult | ParseFailure;

const MAX_EXPR_LENGTH = 512;
const MAX_TOKENS = 256;
const MAX_DEPTH = 48;
const MAX_NODES = 256;

const CONSTANTS: ReadonlyMap<string, number> = new Map<string, number>([
  ['pi', Math.PI],
  ['e', Math.E],
  ['tau', Math.PI * 2],
  ['phi', (1 + Math.sqrt(5)) / 2]
]);

type MathFn = (...args: number[]) => number;

const FUNCTIONS: ReadonlyMap<string, { minArgs: number; maxArgs: number; fn: MathFn }> = new Map([
  ['sin', { minArgs: 1, maxArgs: 1, fn: (a) => Math.sin(a!) }],
  ['cos', { minArgs: 1, maxArgs: 1, fn: (a) => Math.cos(a!) }],
  ['tan', { minArgs: 1, maxArgs: 1, fn: (a) => Math.tan(a!) }],
  ['asin', { minArgs: 1, maxArgs: 1, fn: (a) => Math.asin(a!) }],
  ['acos', { minArgs: 1, maxArgs: 1, fn: (a) => Math.acos(a!) }],
  ['atan', { minArgs: 1, maxArgs: 1, fn: (a) => Math.atan(a!) }],
  ['atan2', { minArgs: 2, maxArgs: 2, fn: (y, x) => Math.atan2(y!, x!) }],
  ['sinh', { minArgs: 1, maxArgs: 1, fn: (a) => Math.sinh(a!) }],
  ['cosh', { minArgs: 1, maxArgs: 1, fn: (a) => Math.cosh(a!) }],
  ['tanh', { minArgs: 1, maxArgs: 1, fn: (a) => Math.tanh(a!) }],
  ['sqrt', { minArgs: 1, maxArgs: 1, fn: (a) => (a! < 0 ? Number.NaN : Math.sqrt(a!)) }],
  ['cbrt', { minArgs: 1, maxArgs: 1, fn: (a) => Math.cbrt(a!) }],
  ['abs', { minArgs: 1, maxArgs: 1, fn: (a) => Math.abs(a!) }],
  ['ln', { minArgs: 1, maxArgs: 1, fn: (a) => (a! <= 0 ? Number.NaN : Math.log(a!)) }],
  [
    'log',
    {
      minArgs: 1,
      maxArgs: 2,
      fn: (a, base) => {
        if (a! <= 0) return Number.NaN;
        if (base === undefined) return Math.log10(a!);
        if (base <= 0 || base === 1) return Number.NaN;
        return Math.log(a!) / Math.log(base);
      }
    }
  ],
  ['log10', { minArgs: 1, maxArgs: 1, fn: (a) => (a! <= 0 ? Number.NaN : Math.log10(a!)) }],
  ['log2', { minArgs: 1, maxArgs: 1, fn: (a) => (a! <= 0 ? Number.NaN : Math.log2(a!)) }],
  ['exp', { minArgs: 1, maxArgs: 1, fn: (a) => Math.exp(a!) }],
  ['floor', { minArgs: 1, maxArgs: 1, fn: (a) => Math.floor(a!) }],
  ['ceil', { minArgs: 1, maxArgs: 1, fn: (a) => Math.ceil(a!) }],
  ['round', { minArgs: 1, maxArgs: 1, fn: (a) => Math.round(a!) }],
  ['sign', { minArgs: 1, maxArgs: 1, fn: (a) => Math.sign(a!) }],
  ['min', { minArgs: 2, maxArgs: 8, fn: (...args) => Math.min(...args) }],
  ['max', { minArgs: 2, maxArgs: 8, fn: (...args) => Math.max(...args) }],
  ['pow', { minArgs: 2, maxArgs: 2, fn: (a, b) => Math.pow(a!, b!) }],
  [
    'sec',
    {
      minArgs: 1,
      maxArgs: 1,
      fn: (a) => {
        const c = Math.cos(a!);
        return Math.abs(c) < 1e-12 ? Number.NaN : 1 / c;
      }
    }
  ],
  [
    'csc',
    {
      minArgs: 1,
      maxArgs: 1,
      fn: (a) => {
        const s = Math.sin(a!);
        return Math.abs(s) < 1e-12 ? Number.NaN : 1 / s;
      }
    }
  ],
  [
    'cot',
    {
      minArgs: 1,
      maxArgs: 1,
      fn: (a) => {
        const t = Math.tan(a!);
        return Math.abs(t) < 1e-12 ? Number.NaN : 1 / t;
      }
    }
  ]
]);

export function tokenize(input: string): { ok: true; tokens: Token[] } | ParseFailure {
  if (input.length > MAX_EXPR_LENGTH) {
    return { ok: false, error: `Expression exceeds ${MAX_EXPR_LENGTH} characters`, pos: MAX_EXPR_LENGTH };
  }

  // Normalize common unicode math symbols into ASCII operators
  const normalized = input
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, 'pi');

  const tokens: Token[] = [];
  let i = 0;

  while (i < normalized.length) {
    const ch = normalized[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (tokens.length >= MAX_TOKENS) {
      return { ok: false, error: 'Expression too complex (token limit exceeded)', pos: i };
    }

    if ((ch >= '0' && ch <= '9') || (ch === '.' && i + 1 < normalized.length && /\d/.test(normalized[i + 1]!))) {
      const start = i;
      let hasDot = false;
      while (i < normalized.length) {
        const c = normalized[i]!;
        if (c >= '0' && c <= '9') {
          i++;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      // Scientific notation e.g. 1e-3 or 2.5E+4
      if (i < normalized.length && (normalized[i] === 'e' || normalized[i] === 'E')) {
        const next = normalized[i + 1];
        const next2 = normalized[i + 2];
        if (
          (next !== undefined && next >= '0' && next <= '9') ||
          ((next === '+' || next === '-') && next2 !== undefined && next2 >= '0' && next2 <= '9')
        ) {
          i++;
          if (normalized[i] === '+' || normalized[i] === '-') i++;
          while (i < normalized.length && normalized[i]! >= '0' && normalized[i]! <= '9') {
            i++;
          }
        }
      }
      tokens.push({ type: 'number', value: normalized.slice(start, i), pos: start });
      continue;
    }

    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      const start = i;
      while (i < normalized.length) {
        const c = normalized[i]!;
        if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c === '_') {
          i++;
        } else {
          break;
        }
      }
      tokens.push({ type: 'ident', value: normalized.slice(start, i).toLowerCase(), pos: start });
      continue;
    }

    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '^' || ch === '%') {
      tokens.push({ type: 'op', value: ch, pos: i });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: '(', pos: i });
      i++;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ')', pos: i });
      i++;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma', value: ',', pos: i });
      i++;
      continue;
    }

    return { ok: false, error: `Unexpected character '${ch}'`, pos: i };
  }

  // Insert implicit multiplication tokens where mathematically unambiguous:
  // number|rparen|ident(non-func) followed by ident|lparen|number
  const expanded: Token[] = [];
  for (let idx = 0; idx < tokens.length; idx++) {
    const cur = tokens[idx]!;
    expanded.push(cur);
    const next = tokens[idx + 1];
    if (!next) continue;

    const isImplicitIdentFactor =
      cur.type === 'ident' &&
      !FUNCTIONS.has(cur.value) &&
      (next.type !== 'lparen' || cur.value.length === 1 || CONSTANTS.has(cur.value));

    const curIsValue = cur.type === 'number' || cur.type === 'rparen' || isImplicitIdentFactor;

    const nextStartsFactor =
      next.type === 'ident' || next.type === 'lparen' || (cur.type === 'rparen' && next.type === 'number');

    if (curIsValue && nextStartsFactor) {
      expanded.push({ type: 'op', value: '*', pos: next.pos });
    }
  }

  expanded.push({ type: 'eof', value: '', pos: normalized.length });
  return { ok: true, tokens: expanded };
}

class Parser {
  private pos = 0;
  private depth = 0;
  private nodes = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.pos] ?? this.tokens[this.tokens.length - 1]!;
  }

  private consume(): Token {
    const tok = this.peek();
    if (this.pos < this.tokens.length - 1) this.pos++;
    return tok;
  }

  private countNode<T extends MathNode>(node: T): T {
    this.nodes++;
    if (this.nodes > MAX_NODES) {
      throw new ParseError('Expression AST node limit exceeded', this.peek().pos);
    }
    return node;
  }

  private enterDepth(): void {
    this.depth++;
    if (this.depth > MAX_DEPTH) {
      throw new ParseError('Maximum nesting depth exceeded', this.peek().pos);
    }
  }

  private exitDepth(): void {
    this.depth--;
  }

  parse(): MathNode {
    const expr = this.parseAddSub();
    const tail = this.peek();
    if (tail.type !== 'eof') {
      throw new ParseError(`Unexpected token '${tail.value}'`, tail.pos);
    }
    return expr;
  }

  private parseAddSub(): MathNode {
    this.enterDepth();
    let left = this.parseMulDiv();
    while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value as '+' | '-';
      const right = this.parseMulDiv();
      left = this.countNode({ kind: 'binary', op, left, right });
    }
    this.exitDepth();
    return left;
  }

  private parseMulDiv(): MathNode {
    this.enterDepth();
    let left = this.parseUnary();
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%')
    ) {
      const op = this.consume().value as '*' | '/' | '%';
      const right = this.parseUnary();
      left = this.countNode({ kind: 'binary', op, left, right });
    }
    this.exitDepth();
    return left;
  }

  private parseUnary(): MathNode {
    this.enterDepth();
    if (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.consume().value as '+' | '-';
      const expr = this.parseUnary();
      this.exitDepth();
      return this.countNode({ kind: 'unary', op, expr });
    }
    const res = this.parsePower();
    this.exitDepth();
    return res;
  }

  // Right-associative exponentiation: 2^3^2 = 2^(3^2), and -x^2 = -(x^2)
  private parsePower(): MathNode {
    this.enterDepth();
    const base = this.parsePrimary();
    if (this.peek().type === 'op' && this.peek().value === '^') {
      this.consume();
      const exponent = this.parseUnary();
      this.exitDepth();
      return this.countNode({ kind: 'binary', op: '^', left: base, right: exponent });
    }
    this.exitDepth();
    return base;
  }

  private parsePrimary(): MathNode {
    this.enterDepth();
    const tok = this.peek();

    if (tok.type === 'number') {
      this.consume();
      const num = Number(tok.value);
      if (!Number.isFinite(num)) {
        throw new ParseError(`Invalid number '${tok.value}'`, tok.pos);
      }
      this.exitDepth();
      return this.countNode({ kind: 'number', value: num });
    }

    if (tok.type === 'ident') {
      this.consume();
      const name = tok.value;
      if (this.peek().type === 'lparen') {
        const fnDef = FUNCTIONS.get(name);
        if (!fnDef) {
          throw new ParseError(`Unknown function '${name}'`, tok.pos);
        }
        this.consume(); // '('
        const args: MathNode[] = [];
        if (this.peek().type !== 'rparen') {
          args.push(this.parseAddSub());
          while (this.peek().type === 'comma') {
            this.consume();
            args.push(this.parseAddSub());
          }
        }
        if (this.peek().type !== 'rparen') {
          throw new ParseError(`Expected ')' after arguments to ${name}`, this.peek().pos);
        }
        this.consume(); // ')'
        if (args.length < fnDef.minArgs || args.length > fnDef.maxArgs) {
          throw new ParseError(
            `Function '${name}' expects ${fnDef.minArgs === fnDef.maxArgs ? fnDef.minArgs : `${fnDef.minArgs}-${fnDef.maxArgs}`} argument(s)`,
            tok.pos
          );
        }
        this.exitDepth();
        return this.countNode({ kind: 'call', name, args });
      }
      this.exitDepth();
      return this.countNode({ kind: 'variable', name });
    }

    if (tok.type === 'lparen') {
      this.consume();
      const expr = this.parseAddSub();
      if (this.peek().type !== 'rparen') {
        throw new ParseError("Missing closing ')'", this.peek().pos);
      }
      this.consume();
      this.exitDepth();
      return expr;
    }

    throw new ParseError(`Unexpected token '${tok.value || 'end of expression'}'`, tok.pos);
  }
}

class ParseError extends Error {
  constructor(
    message: string,
    public readonly pos: number
  ) {
    super(message);
  }
}

export function parseExpression(source: string): MathParseOutcome {
  const trimmed = source.trim();
  if (!trimmed) {
    return { ok: false, error: 'Expression is empty', pos: 0 };
  }
  // Support optional "y = ..." or "f(x) = ..." prefix cleanly
  const cleaned = trimmed.replace(/^(?:y|f\s*\(\s*x\s*\))\s*=\s*/i, '');
  const tokenized = tokenize(cleaned);
  if (!tokenized.ok) return tokenized;

  try {
    const parser = new Parser(tokenized.tokens);
    const ast = parser.parse();
    return { ok: true, ast };
  } catch (err) {
    if (err instanceof ParseError) {
      return { ok: false, error: err.message, pos: err.pos };
    }
    return { ok: false, error: 'Failed to parse expression', pos: 0 };
  }
}

export function evaluateAST(node: MathNode, vars: Record<string, number> = {}): number {
  let result: number;
  switch (node.kind) {
    case 'number':
      return node.value;
    case 'variable': {
      if (Object.prototype.hasOwnProperty.call(vars, node.name)) {
        const v = vars[node.name]!;
        return Number.isFinite(v) ? v : Number.NaN;
      }
      const c = CONSTANTS.get(node.name);
      if (c !== undefined) return c;
      return Number.NaN;
    }
    case 'unary': {
      const val = evaluateAST(node.expr, vars);
      if (!Number.isFinite(val)) return Number.NaN;
      return node.op === '-' ? -val : val;
    }
    case 'binary': {
      const l = evaluateAST(node.left, vars);
      const r = evaluateAST(node.right, vars);
      if (!Number.isFinite(l) || !Number.isFinite(r)) return Number.NaN;
      switch (node.op) {
        case '+':
          result = l + r;
          break;
        case '-':
          result = l - r;
          break;
        case '*':
          result = l * r;
          break;
        case '/':
          if (Math.abs(r) < 1e-15) return Number.NaN;
          result = l / r;
          break;
        case '%':
          if (Math.abs(r) < 1e-15) return Number.NaN;
          result = l % r;
          break;
        case '^':
          if (l < 0 && !Number.isInteger(r)) return Number.NaN;
          if (l === 0 && r < 0) return Number.NaN;
          result = Math.pow(l, r);
          break;
      }
      return Number.isFinite(result) ? result : Number.NaN;
    }
    case 'call': {
      const def = FUNCTIONS.get(node.name);
      if (!def) return Number.NaN;
      const evaluatedArgs = node.args.map((a) => evaluateAST(a, vars));
      if (evaluatedArgs.some((v) => !Number.isFinite(v))) return Number.NaN;
      result = def.fn(...evaluatedArgs);
      return Number.isFinite(result) ? result : Number.NaN;
    }
  }
}

export type CompiledMathFn = (x: number) => number;

export function compileExpression(
  source: string
): { ok: true; fn: CompiledMathFn; ast: MathNode } | ParseFailure {
  const parsed = parseExpression(source);
  if (!parsed.ok) return parsed;
  const { ast } = parsed;
  return {
    ok: true,
    ast,
    fn: (x: number) => {
      if (!Number.isFinite(x)) return Number.NaN;
      return evaluateAST(ast, { x });
    }
  };
}

export interface SampledPoint {
  x: number;
  y: number;
}

export function sampleFunction(
  fn: CompiledMathFn,
  xMin: number,
  xMax: number,
  samples = 320,
  ySpanHint = 20
): SampledPoint[][] {
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || !(xMax > xMin) || samples < 2) return [];
  const clampedSamples = Math.min(Math.max(Math.floor(samples), 16), 2000);
  const dx = (xMax - xMin) / clampedSamples;
  const maxJump = Math.max(ySpanHint * 1.6, 25);

  const segments: SampledPoint[][] = [];
  let current: SampledPoint[] = [];
  let prevY: number | null = null;

  for (let i = 0; i <= clampedSamples; i++) {
    const x = xMin + i * dx;
    const y = fn(x);
    const valid = Number.isFinite(y) && Math.abs(y) < 1e7;

    if (!valid) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
      prevY = null;
      continue;
    }

    // Break asymptotic discontinuities (e.g., tan(x), 1/x)
    if (prevY !== null && Math.abs(y - prevY) > maxJump) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    }

    current.push({ x, y });
    prevY = y;
  }

  if (current.length > 0) segments.push(current);
  return segments;
}

export function findIntersections(
  fnA: CompiledMathFn,
  fnB: CompiledMathFn,
  xMin: number,
  xMax: number,
  steps = 200
): SampledPoint[] {
  if (!(xMax > xMin)) return [];
  const results: SampledPoint[] = [];
  const dx = (xMax - xMin) / steps;

  let prevX = xMin;
  let prevDiff = fnA(prevX) - fnB(prevX);

  for (let i = 1; i <= steps; i++) {
    const curX = xMin + i * dx;
    const curDiff = fnA(curX) - fnB(curX);

    if (Number.isFinite(prevDiff) && Number.isFinite(curDiff)) {
      if (Math.abs(curDiff) < 1e-6) {
        const y = fnA(curX);
        if (Number.isFinite(y)) pushUniquePoint(results, curX, y);
      } else if (prevDiff * curDiff < 0) {
        // Bisection refinement (24 iterations -> < 1e-7 accuracy)
        let lo = prevX;
        let hi = curX;
        let loVal = prevDiff;
        for (let iter = 0; iter < 24; iter++) {
          const mid = (lo + hi) * 0.5;
          const midVal = fnA(mid) - fnB(mid);
          if (!Number.isFinite(midVal)) break;
          if (Math.abs(midVal) < 1e-7) {
            lo = hi = mid;
            break;
          }
          if (loVal * midVal <= 0) {
            hi = mid;
          } else {
            lo = mid;
            loVal = midVal;
          }
        }
        const rootX = (lo + hi) * 0.5;
        const yA = fnA(rootX);
        const yB = fnB(rootX);
        if (Number.isFinite(yA) && Number.isFinite(yB) && Math.abs(yA - yB) < 0.25) {
          pushUniquePoint(results, rootX, (yA + yB) * 0.5);
        }
      }
    }

    prevX = curX;
    prevDiff = curDiff;
  }

  return results;
}

function pushUniquePoint(list: SampledPoint[], x: number, y: number): void {
  for (const existing of list) {
    if (Math.hypot(existing.x - x, existing.y - y) < 1e-2) return;
  }
  list.push({ x, y });
}
