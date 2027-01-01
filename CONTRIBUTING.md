# Contributing to ChalkForge

Thank you for considering contributing to **ChalkForge**! We welcome bug reports, educational feature suggestions, performance improvements, and pull requests.

## Core Design Principles
1. **Zero Runtime Dependencies**: All production code bundled into `assets/app.js` must remain 100% browser-native with zero third-party runtime dependencies or external CDN links.
2. **No `eval()` / `new Function()`**: Any mathematical or notation parsing must use safe explicit tokenizers and recursive-descent parsers with strict resource bounds.
3. **Strict TypeScript**: All code under `src/` and `tests/` must pass `npm run typecheck` with `strict: true` and `noUncheckedIndexedAccess: true`.
4. **High-DPI &amp; Static-Ready**: Every visual element must render crisply on both Canvas (high-DPI) and Vector SVG export.

## Development Workflow

```bash
npm install
npm run dev        # Launches local static dev server + esbuild watch
npm run typecheck  # Runs tsc --noEmit
npm run build      # Builds minified assets/app.js
npm test           # Runs Vitest unit test suite
```

## Submitting a Pull Request
1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Add or update unit tests in `tests/` covering your changes.
3. Ensure `npm run typecheck`, `npm run build`, and `npm test` all pass cleanly.
4. Open a pull request describing the motivation, behavior changes, and screenshots (if UI-related).
