# ChalkForge

Interactive infinite-canvas digital whiteboard built for teachers, STEM lessons, and live diagrams.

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
<summary><strong>Key Features</strong></summary>

- Smooth infinite canvas with pan, zoom, grid/dot/isometric/lined paper backgrounds, and dark/classroom light themes.
- Full drawing toolkit: freehand pen, highlighter, laser pointer, shapes, connectors, sticky notes, text, and live math equation / graph plotter.
- Multi-slide lesson deck manager, undo/redo history, layer controls, and one-click PNG/SVG/JSON export.
- Zero external dependencies — runs completely offline in any modern browser.

</details>

<details>
<summary><strong>Shortcuts & Development Scripts</strong></summary>

- **Space + Drag** or Middle Mouse: Pan canvas
- **Mouse Wheel**: Zoom in / out
- **Ctrl+Z / Ctrl+Y**: Undo / Redo
- **Export**: Download clean PNG, SVG, or reusable `.json` lesson board files.

```bash
npm run dev        # Run local dev server
npm run build      # Bundle browser build
npm test           # Run geometry and canvas state tests
```

</details>

---

Built by **[Steve (@thesamuraisteve)](https://github.com/thesamuraisteve)** · Copyright (c) 2026 Steve (@thesamuraisteve) · Released under the [MIT License](LICENSE).
