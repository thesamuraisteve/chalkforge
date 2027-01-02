# ChalkForge

Interactive infinite-canvas digital whiteboard built for teachers, STEM lessons, live diagrams, and modular classroom widgets.

**[Launch Live App](https://thesamuraisteve.github.io/chalkforge/)** · [Report a Bug](https://github.com/thesamuraisteve/chalkforge/issues) · [MIT License](LICENSE) · Zero Runtime Dependencies

![ChalkForge UI Preview](docs/preview.png)

## Quick Start

Launch directly in your browser (zero install), or run locally:

- **Browser (no install):** Open **[https://thesamuraisteve.github.io/chalkforge/](https://thesamuraisteve.github.io/chalkforge/)**
- **Run locally:**

```bash
git clone https://github.com/thesamuraisteve/chalkforge.git
cd chalkforge
npm install
npm run dev
```

<details>
<summary><strong>Installation Help &amp; Troubleshooting (Windows, PowerShell, <code>npm.cmd</code>)</strong></summary>

### Prerequisites
- **Node.js 18+** (includes `npm`) — download LTS from [nodejs.org](https://nodejs.org/)
- **Git** — download from [git-scm.com](https://git-scm.com/)

### If `npm` fails on Windows PowerShell
Windows PowerShell often blocks `npm.ps1` with:
> `npm.ps1 cannot be loaded because running scripts is disabled on this system.`

You have **three easy ways** to fix this:
1. **Use `npm.cmd` instead of `npm`** (fastest, no system changes):
   ```powershell
   npm.cmd install
   npm.cmd run build
   npm.cmd run dev
   ```
2. **Or run the commands in Command Prompt (`cmd`)** or Git Bash instead of PowerShell.
3. **Or allow local scripts for your user account** once in PowerShell, then use normal `npm`:
   ```powershell
   Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
   ```

### Other common issues
- **`node` or `npm` is not recognized:** Install Node.js LTS from [nodejs.org](https://nodejs.org/) and close/reopen your terminal so `PATH` refreshes.
- **`npm.cmd` still not found:** Add `C:\Program Files\nodejs\` to your Windows System `PATH` or run the Node.js installer's Repair option.
- **No Node.js installed?** You do not need Node.js to use ChalkForge — just open the live link at [https://thesamuraisteve.github.io/chalkforge/](https://thesamuraisteve.github.io/chalkforge/) in any modern browser.

</details>

<details>
<summary><strong>Key Features, Themes &amp; Controllability</strong></summary>

- **Usability &amp; Controllability:** Multi-select marquee box (`V`) with additive `Shift`-select, group drag, `Ctrl+D` duplicate, **Lock / Unlock (`L`)** to protect background diagrams, step-by-step **Layer Z-Order (`[` / `]`)**, toggleable **Snap-to-Grid (`G`)**, and live cyan **Smart Alignment Guides**.
- **Minimap, Zen Mode &amp; Command Palette:** Collapsible bottom-right **Minimap Navigator** (click/drag to jump anywhere on the infinite canvas), 1-click **Zen / Presenter Mode (`F`)** with floating teaching pill, and instant fuzzy-search **Command Palette (`Ctrl+K`)**.
- **5 Classroom Board Themes (`⚙ Customize`):** `Midnight Slate`, `Classic Chalkboard`, `Classroom Paper` (light), `Engineering Blueprint`, and `High-Contrast OLED` — plus custom accent color, grid size (`16/24/32/48px`), stroke smoothing (`0–100%`), typography (`Clean Sans`, `Chalk / Handwritten`, `Technical Mono`), tool labels toggle, and workspace persistence in `localStorage`.
- **Full STEM Drawing Studio:** Smooth velocity-sensitive ink pen, highlighter, laser pointer, shapes, anchored smart connectors, sticky notes, text, interactive ruler &amp; protractor, live math function grapher, LaTeX-like formula cards, multi-slide lesson deck, step-by-step playback, and PNG/SVG/JSON export.

</details>

<details>
<summary><strong>6 Modular Classroom Add-Ons (<code>🧩 Add-Ons</code>)</strong></summary>

Enable or disable add-ons individually in the Add-Ons Marketplace Drawer:

1. **Scientific &amp; Graphing Calculator Widget:** Safe zero-eval expression evaluator (`sin`, `cos`, `tan`, `sqrt`, `log`, `ln`, `pi`, `^`, RAD/DEG) with 1-click **Plot on Board** directly into a Graph card.
2. **Classroom Timer &amp; Stopwatch Widget:** Dockable countdown timer (`1m / 3m / 5m / 10m` + custom) and stopwatch with subtle Web Audio completion chime.
3. **STEM Formula &amp; Symbol Stamp Pack:** Categorized 1-click formula cards across Calculus, Physics, Chemistry, Linear Algebra, and Statistics.
4. **Data Table &amp; Mini Chart Builder:** Enter `Label, Value` or CSV rows and stamp editable Bar Charts or Data Tables straight onto the board (with full SVG/PNG export).
5. **Code &amp; Algorithm Stencil Pack:** 1-click syntax-highlighted code blocks, Binary Tree nodes, Flowcharts, Venn Diagrams, T-Charts, Unit Circles, and Coordinate Planes.
6. **Live Class Poll / Exit Ticket Widget:** Interactive `A / B / C / D` classroom vote counter with live percentage bars and 1-click **Stamp Results to Board**.

</details>

<details>
<summary><strong>Shortcuts &amp; Development Scripts</strong></summary>

- **`Ctrl+K`**: Fuzzy Command Palette
- **`F`**: Toggle Zen / Presenter Mode · **`G`**: Toggle Snap-to-Grid
- **`V`**: Select / Marquee Box · **`L`**: Lock / Unlock · **`[` / `]`**: Send Backward / Bring Forward
- **`Space + Drag`** or Middle Mouse: Pan · **Wheel**: Zoom at cursor · **`0`**: Fit slide
- **`Ctrl+Z / Ctrl+Y`**: Undo / Redo · **`Ctrl+D`**: Duplicate · **`Delete`**: Remove unlocked selection
- **`1` / `2`**: Interactive Ruler / Protractor · **`?`**: Full Shortcuts Overlay

```bash
npm run dev        # Run local dev server
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm run build      # Bundle browser build
npm test           # Run Vitest unit suite
```

</details>

---

Built by **[Steve (@thesamuraisteve)](https://github.com/thesamuraisteve)** · Copyright (c) 2026 Steve (@thesamuraisteve) · Released under the [MIT License](LICENSE).
