# ChalkForge

<p align="center">
  <strong>Infinite-Canvas Educational Digital Whiteboard Studio for STEM, Math, Physics, CS &amp; Visual Teaching</strong>
</p>

<p align="center">
  <a href="https://github.com/thesamuraisteve/chalkforge/actions/workflows/ci.yml"><img src="https://github.com/thesamuraisteve/chalkforge/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/thesamuraisteve/chalkforge/actions/workflows/pages.yml"><img src="https://github.com/thesamuraisteve/chalkforge/actions/workflows/pages.yml/badge.svg" alt="GitHub Pages" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-teal.svg" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/runtime%20dependencies-0-brightgreen.svg" alt="Zero Runtime Dependencies" />
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6.svg" alt="Strict TypeScript" />
</p>

---

**ChalkForge** is a 100% browser-native, zero-runtime-dependency digital whiteboard built from the ground up for teachers, tutors, lecturers, and students. It pairs silky-smooth infinite-canvas ink with dedicated STEM teaching superpowers â€” including a live interactive math function plotter (backed by a safe recursive-descent parser with **zero `eval()`**), a zero-CDN LaTeX-like formula renderer, draggable on-canvas Ruler &amp; Protractor geometry overlays, multi-slide lesson decks, and step-by-step stroke playback.

> **Live Demo (GitHub Pages):** `https://thesamuraisteve.github.io/chalkforge/`  
> **Repository:** `https://github.com/thesamuraisteve/chalkforge`

---

## Flagship Features

### Infinite 60fps High-DPI Canvas
- **Cursor-Centered Zoom (`10%`â€“`400%`)** via scroll wheel, toolbar buttons, or `+`/`-`/`0` (Fit All).
- **Smooth Panning** with `Space + Drag` or middle-click drag.
- **5 Educational Board Backgrounds**: Dot Grid, Graph Paper (with major/minor gridlines), Ruled Lined (with margin), Isometric Grid, and Blank Board.
- **Dual Studio Themes**: **Dark Chalkboard** and **Light Classroom** with instant toggling.

### Ultra-Smooth Freehand Ink &amp; Visual Diagramming
- **Pen &amp; Highlighter**: Catmull-Rom spline interpolation + quadratic Bezier smoothing + velocity-sensitive variable-width ink ribbon polygons that stay razor sharp at 400% zoom.
- **Precision Stroke-Object Eraser**: Sweep to remove individual strokes or objects cleanly.
- **Smart Shapes &amp; Snapping Connectors**: Rectangles, Circles/Ellipses, Decision Diamonds, Lines, and Arrows that snap magnetically to shape edge anchors (`top`, `right`, `bottom`, `left`) and stay attached when moving diagrams.
- **Rich Text &amp; Color-Coded Sticky Notes**: Double-click inline editing with automatic sizing and soft folded-corner cards.
- **Presentation Laser Pointer**: Glowing, fading multi-layer ruby laser trail for live lessons and screen recordings.

### Dedicated STEM &amp; Classroom Superpowers
- **Live Interactive Math Function Grapher Widget**: Drop a coordinate plane directly onto the board, plot multiple simultaneous equations (`sin(x)`, `0.25*x^2 - 1`, `log2(x)`, `cos(2*x)/x`, etc.), zoom axes, hover for real-time `(x, f(x))` crosshair readouts, and automatically highlight curve intersections via bisection refinement.
- **Zero-CDN Math &amp; Formula Notation Card**: Native Canvas &amp; Vector SVG renderer for fractions (`\frac{a}{b}`), radicals (`\sqrt[n]{x}`), superscripts/subscripts (`x^2`, `a_{i,j}`), calculus/logic operators (`\int`, `\sum`, `\prod`, `\lim`, `\Rightarrow`, `\infty`), Greek symbols (`\alpha`â€“`\Omega`), and matrices (`\begin{bmatrix}...\end{bmatrix}`).
- **Interactive Geometry Overlay**: Toggleable on-canvas **Ruler** (with straight-edge pen snapping + 15Â° `Shift`-rotation) and **Protractor** (0Â°â€“180Â° degree ticks + rotatable pivot).

### Multi-Slide Lesson Decks, Playback &amp; Export
- **Multi-Slide Boards**: Add, duplicate, rename (double-click pill), reorder, and switch slides with `PageUp`/`PageDown`.
- **Step-by-Step Stroke Playback Mode**: Scrub through the chronological order every stroke, equation, and diagram was added â€” with Play/Pause, `0.5x`/`1x`/`2x` speed control, and `[` / `]` frame stepping.
- **Built-in Sample Lesson**: Click **âœ¨ Sample Lesson** anytime to load the 3-slide *"Calculus &amp; Algorithms Lesson Demo"* (Derivatives &amp; Tangents, Binary Search &amp; Big-O Complexity, Unit Circle &amp; Rotation Matrices).
- **Productivity &amp; Export**: 100-step Undo/Redo (`Ctrl+Z`/`Ctrl+Y`), Multi-select &amp; Marquee selection, Copy/Paste/Duplicate, Z-order (`Front`/`Back`), `localStorage` auto-save, **2x High-DPI PNG export**, **Crisp Vector SVG export**, and **Lesson `.json` import/export**.

---

## Architecture

```mermaid
flowchart LR
  UI["ChalkForgeApp (src/app/ChalkForgeApp.ts)"] --> Engine["Canvas & Geometry Engine (src/engine/)"]
  UI --> Math["Safe Math Parser & Formula AST (src/math/)"]
  Engine --> Renderer["High-DPI Renderer (renderer.ts)"]
  Engine --> Strokes["Catmull-Rom Ink Ribbon (strokes.ts)"]
  Engine --> Geometry["Transforms, Hit-Testing, Anchors (geometry.ts)"]
  Engine --> History["Immutable Undo/Redo Stack (history.ts)"]
  Engine --> Exporter["Vector SVG & JSON Serializer (exporter.ts)"]
  Math --> Parser["Recursive-Descent Parser â€” No eval() (parser.ts)"]
  Math --> Formula["LaTeX-like Canvas & SVG Typesetter (formula.ts)"]
```

### Safe Math Expression Grammar (Zero `eval()`)
`src/math/parser.ts` implements a dedicated lexer and recursive-descent parser with strict bounds (`MAX_EXPR_LENGTH = 512`, `MAX_TOKENS = 256`, `MAX_DEPTH = 48`, `MAX_NODES = 256`) and `Map`-backed function/constant lookup (immune to prototype pollution):

- **Operators**: `+`, `-`, `*`, `/`, `%`, right-associative `^`, unary `+/-`, implicit multiplication (`2x`, `3(x+1)`, `2sin(x)`).
- **Functions**: `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`, `sinh`, `cosh`, `tanh`, `sec`, `csc`, `cot`, `sqrt`, `cbrt`, `abs`, `ln`, `log`, `log10`, `log2`, `exp`, `floor`, `ceil`, `round`, `sign`, `min`, `max`, `pow`.
- **Constants**: `pi`, `e`, `tau`, `phi`.

---

## Quick Start

### Prerequisites
- Node.js 20+ and npm (dev tooling only; the compiled web app has **zero runtime dependencies**).

### Install, Develop, Build &amp; Test

```bash
git clone https://github.com/thesamuraisteve/chalkforge.git
cd chalkforge
npm install

# Start local dev server with esbuild watch at http://127.0.0.1:5173
npm run dev

# Type-check with strict TypeScript
npm run typecheck

# Build static production bundle (assets/app.js)
npm run build

# Run the Vitest unit test suite
npm test
```

> **Windows PowerShell note:** Use `npm.cmd` (e.g., `npm.cmd install`, `npm.cmd run dev`, `npm.cmd test`).

Because `index.html`, `assets/styles.css`, and `assets/app.js` are 100% static with no external CDN calls, you can deploy the repository root directly to **GitHub Pages**, Netlify, Cloudflare Pages, or open it from any static file server.

---

## Keyboard Shortcuts

| Shortcut | Action | Shortcut | Action |
| :--- | :--- | :--- | :--- |
| `V` | Select &amp; Move | `T` | Text Label |
| `P` | Smooth Pen | `S` | Sticky Note |
| `H` | Highlighter | `G` | Math Function Grapher |
| `E` | Stroke Eraser | `F` | Formula Notation Card |
| `R` | Rectangle | `L` | Laser Pointer |
| `O` | Circle / Ellipse | `1` / `2` | Toggle Ruler / Protractor |
| `D` | Decision Diamond | `[` / `]` | Step Playback Back / Forward |
| `I` / `A` | Line / Smart Arrow | `Space + Drag` | Pan Infinite Canvas |
| `+` / `-` / `0` | Zoom In / Out / Fit All | `PageUp` / `PageDown` | Switch Slides |
| `Ctrl+Z` / `Ctrl+Y` | Undo / Redo | `Ctrl+C` / `V` / `D` | Copy / Paste / Duplicate |
| `Delete` / `Backspace` | Delete Selection | `?` | Open Shortcuts Sheet |

---

## Contributing &amp; Security

- Read [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines on submitting PRs and running checks.
- Read [SECURITY.md](./SECURITY.md) for our vulnerability disclosure process and parser sandboxing guarantees.
- See [CHANGELOG.md](./CHANGELOG.md) for release notes.

## License

MIT Â© [ChalkForge Contributors](./LICENSE)
