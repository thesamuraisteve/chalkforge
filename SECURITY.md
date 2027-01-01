# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| `1.x` | Yes |

## Security Architecture

ChalkForge is designed as a 100% client-side, zero-runtime-dependency static application:
- **No `eval()` or dynamic code execution**: The math expression plotter (`src/math/parser.ts`) uses a custom recursive-descent parser and AST evaluator with strict length, token, depth, and AST node limits.
- **Prototype-safe dispatch**: Math functions and constants are stored in `ReadonlyMap` instances rather than plain objects, preventing prototype-chain lookup abuse (`constructor`, `__proto__`, `toString`, etc.).
- **XML/SVG Escaping**: All text, labels, and formulas written into exported Vector SVG files are strictly XML-escaped.
- **No External Network Requests**: ChalkForge makes zero outbound network or CDN requests at runtime; lessons stay local in browser `localStorage` or user-exported JSON files.

## Reporting a Vulnerability

If you discover a security issue (for example, an XSS vector in SVG export or a parser DoS edge case), please do **not** open a public issue with exploit details. Instead, report it privately via GitHub Security Advisories on `https://github.com/thesamuraisteve/chalkforge/security/advisories/new`. We aim to acknowledge reports within 48 hours.
