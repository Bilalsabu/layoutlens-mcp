# layoutlens-mcp

Deterministic design consistency auditor, visual regression comparator, accessibility checker, and MCP server powered by Playwright and `axe-core`.

*(Working title: PixelGuard — published as `layoutlens-mcp` to avoid naming collisions with the existing `pixelguard` npm package and GitHub repositories.)*

## Problem

Visual regressions, horizontal overflow, overlapping controls, clipped text, spacing drift, and WCAG violations often slip past functional tests and code review. `layoutlens-mcp` runs a deterministic rule engine in a real headless browser (auto-detecting installed Chrome, Chromium, or Edge) and clearly separates **objective layout/accessibility defects** from **design consistency recommendations**.

## Key Features

- **Objective defect detection** — `horizontal-overflow`, `overlapping-elements`, `text-clipping`, and WCAG `axe-core` accessibility violations.
- **Design consistency checks** — heading hierarchy inversions, font-family spread, button height/radius drift, off-grid spacing, border-radius spread, and color palette drift.
- **Design token extraction** — collects colors, backgrounds, font families, font sizes, border radii, and spacing values.
- **Visual annotations** — renders labeled bounding-box overlays onto `annotated.png` alongside `baseline.png`.
- **Screenshot diffing** — pixel-by-pixel PNG comparison via `pngjs` and `pixelmatch`.
- **Reports** — emits HTML, Markdown, and JSON reports with severity, selector, reasoning, and suggested fixes.
- **Dual interface** — standalone CLI (`layoutlens`) and 3-tool MCP server (`layoutlens mcp`) for Codex, Claude Code, Antigravity, and Cursor.

## Verified Results

Measured locally on Windows with Node.js `v24.16.0` and installed Google Chrome:

| Fixture / Check | Measured Result |
| --- | --- |
| `examples/fixtures/buggy-site.html` | Score **`0 / 100`**, **18 issues** (`10` defects, `8` recommendations) in `1,501 ms` |
| `examples/fixtures/clean-site.html` | Score **`100 / 100`**, **0 issues** in `1,276.19 ms` |
| Test suite (`vitest run --coverage`) | **5/5 suites, 12/12 tests passed** (`81.96%` lines/stmts, `85.84%` branches, `90%` funcs) |
| Package tarball (`npm pack --dry-run`) | **`25.8 kB`** compressed (`104.8 kB` unpacked, `39` files) |

## Installation

### Requirements

- Node.js `>= 20` (Node.js `24` recommended)
- Google Chrome, Chromium, or Microsoft Edge (or set `CHROME_PATH`)

```bash
git clone https://github.com/Bilalsabu/layoutlens-mcp.git
cd layoutlens-mcp
npm install
npm run build
```

## Quick Start

```bash
# Audit a local HTML fixture or authorized URL
node dist/cli.js scan examples/fixtures/buggy-site.html --out reports

# Audit a clean fixture
node dist/cli.js scan examples/fixtures/clean-site.html --out reports-clean

# Compare two PNG screenshots
node dist/cli.js compare baseline.png current.png --diff diff.png

# Re-render Markdown from JSON report
node dist/cli.js report reports/report.json

# Start MCP stdio server
node dist/cli.js mcp
```

## Architecture

```mermaid
flowchart LR
  Input["CLI / MCP Client"] --> Scan["Scanner (src/scanner.ts)"]
  Scan --> Browser["playwright-core (Chrome/Edge)"]
  Browser --> DOM["DOM Snapshot + axe-core"]
  DOM --> Rules["Rule Engine (src/rules.ts)"]
  Rules --> Report["Reporters (src/reporter.ts)"]
  Input --> Diff["Comparator (src/compare.ts)"]
  Diff --> PNG["pngjs + pixelmatch"]
```

## Exposed MCP Tools

| Tool | Description |
| --- | --- |
| `list_rules` | List all deterministic defect and consistency rules. |
| `scan_url` | Audit an `http://`, `https://`, or `file://` URL and write HTML/Markdown/JSON/PNG artifacts. |
| `compare_screenshots` | Compare two PNG files and return mismatch pixel count, percentage, and diff image path. |

## Responsible Use & Security

Only scan **local, owned, or explicitly authorized** websites. See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE) — Copyright (c) 2026 Bilal Sabu.
