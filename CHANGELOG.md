# Changelog

All notable changes are documented here following [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-30

### Added
- Deterministic rule engine separating objective layout defects from design consistency recommendations (`src/rules.ts`).
- Headless browser scanner using `playwright-core` with auto-detection for Chrome/Chromium/Edge (`src/scanner.ts`).
- `axe-core` WCAG accessibility auditing mapped into unified issue severity format.
- Visual bounding-box overlay annotation exported to `annotated.png`.
- Pixel-by-pixel screenshot comparison using `pngjs` + `pixelmatch` (`src/compare.ts`).
- HTML, Markdown, and JSON report generation (`src/reporter.ts`).
- Design token extraction (colors, fonts, sizes, border radii, spacing values).
- CLI (`layoutlens`) with `scan`, `compare`, `report`, and `mcp` subcommands.
- MCP server exposing `scan_url`, `compare_screenshots`, and `list_rules` over stdio.
- Automated test fixtures (`examples/fixtures/buggy-site.html`, `clean-site.html`) and Vitest E2E suite.
