# ChalkForge

An infinite-canvas digital whiteboard built for math, physics, CS, and visual teaching—running directly in the browser with zero runtime dependencies.

**Live demo:** https://thesamuraisteve.github.io/chalkforge/

![ChalkForge whiteboard preview](docs/preview.png)

## What you can do

- **Write and diagram freely** — Velocity-sensitive freehand ink, highlighter, stroke eraser, sticky notes, text labels, laser pointer, and shapes (rectangles, ellipses, diamonds) with smart arrows that stay anchored when you move elements.
- **Plot live math functions** — Drop a coordinate graph directly onto the board, plot multiple equations (`sin(x)`, `0.25*x^2 - 1`, `log2(x)`, etc.), inspect `(x, f(x))` values on hover, and highlight curve intersections automatically. Powered by a custom recursive-descent parser (no `eval()`).
- **Render math formulas natively** — Write LaTeX-like expressions (`\frac{a}{b}`, `\sqrt{x}`, `\int_a^b`, `\sum_{i=1}^n`, Greek letters, and matrices) straight onto Canvas and SVG with no external fonts or CDN calls.
- **Measure on the board** — Toggle an on-canvas Ruler (with straight-edge pen snapping and 15° `Shift`-rotation) and Protractor.
- **Teach with slides & playback** — Organize multi-slide lessons, switch between Dark Chalkboard and Light Classroom themes (with automatic ink contrast adaptation) across 5 board backgrounds, and scrub step-by-step through how a slide was drawn.
- **Export anywhere** — Save lessons as `.json`, export slides as 2x high-DPI PNG or standalone Vector SVG, or open the built-in 3-slide Calculus & Algorithms sample deck.

## Keyboard shortcuts

| Key | Action | Key | Action |
| :--- | :--- | :--- | :--- |
| `V` | Select & move | `T` / `S` | Text / Sticky note |
| `P` / `H` / `E` | Pen / Highlighter / Eraser | `G` / `F` | Graph widget / Formula card |
| `R` / `O` / `D` | Rectangle / Ellipse / Diamond | `L` | Laser pointer |
| `I` / `A` | Line / Smart arrow | `1` / `2` | Toggle Ruler / Protractor |
| `Space + Drag` | Pan canvas | `+` / `-` / `0` | Zoom in / out / Fit slide |
| `PageUp` / `PageDown` | Previous / next slide | `[` / `]` | Step playback back / forward |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo | `Ctrl+C` / `V` / `D` | Copy / Paste / Duplicate |
| `Delete` | Remove selection | `?` | Shortcut reference |

## Run locally

Requires Node.js 20+ (used for building and tests; the built app itself is static HTML, CSS, and JS).

```bash
git clone https://github.com/thesamuraisteve/chalkforge.git
cd chalkforge
npm install

npm run dev        # esbuild watch + local server at http://127.0.0.1:5173
npm run typecheck  # strict TypeScript check
npm run build      # bundle production assets/app.js
npm test           # run Vitest unit tests
```

On Windows PowerShell, use `npm.cmd` (for example, `npm.cmd run dev`).

## Architecture & tests

- `src/app/ChalkForgeApp.ts` — Studio layout, tool state, pointer/keyboard interactions, slide deck, playback, and inspector controls.
- `src/engine/` — High-DPI Canvas renderer (`renderer.ts`), Catmull-Rom variable-width ink (`strokes.ts`), transforms/hit-testing/fitting (`geometry.ts`), theme contrast adapter (`colors.ts`), immutable undo/redo (`history.ts`), and SVG/JSON export (`exporter.ts`).
- `src/math/` — Sandboxed recursive-descent expression parser (`parser.ts`) and native Canvas/SVG formula typesetter (`formula.ts`).
- `tests/` — Vitest suites covering the math parser, formula layout, ink smoothing, geometry, theme adaptation, and SVG/JSON serialization.

## License

MIT — see [LICENSE](./LICENSE).
