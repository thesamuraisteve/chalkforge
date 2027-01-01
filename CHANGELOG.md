# Changelog

All notable changes to **ChalkForge** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2025-01-01

### Added
- **Infinite 60fps High-DPI Canvas Engine**: Cursor-centered scroll-wheel zoom (`10%`–`400%`), `Space + Drag` / middle-click pan, Fit-to-Content, and 5 educational backgrounds (Dot Grid, Graph Paper, Ruled Lined, Isometric Grid, Blank Board).
- **Dual Studio Themes**: Dark Chalkboard and Light Classroom modes.
- **Smooth Freehand Ink**: Catmull-Rom spline interpolation, velocity-sensitive variable-width ink ribbon rendering, highlighter mode, and stroke-object eraser.
- **Diagramming &amp; Classroom Tools**: Rectangles, Ellipses, Diamonds, Lines, Smart Arrows with magnetic edge-anchor snapping, inline-editable Text &amp; color-coded Sticky Notes, and a glowing multi-layer Presentation Laser Pointer.
- **Safe Recursive-Descent Math Expression Parser &amp; Live Grapher**: Zero `eval()`, prototype-pollution safe `Map` dispatch, AST depth/node guards, discontinuity-breaking curve sampling, hover value crosshair inspection, and bisection intersection finder.
- **Zero-CDN Math Formula Renderer**: Supports fractions, radicals, superscripts/subscripts, Greek/calculus/logic symbols, and bracketed/parenthesized matrices in both Canvas and Vector SVG.
- **Interactive Geometry Overlay**: Draggable and rotatable on-canvas Ruler (with straight-edge pen snapping) and Protractor.
- **Multi-Slide Lesson Decks &amp; Step-by-Step Playback**: Slide add/duplicate/rename/reorder/delete, chronological step scrubber (`0.5x`/`1x`/`2x`), and built-in 3-slide *Calculus &amp; Algorithms Lesson Demo*.
- **Export &amp; Persistence**: 2x High-DPI PNG export, crisp standalone Vector SVG export, JSON lesson import/export, `localStorage` auto-save, and 28 Vitest unit tests.
