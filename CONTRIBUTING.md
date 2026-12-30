# Contributing to `layoutlens-mcp`

Thank you for helping improve `layoutlens-mcp`.

## Development Setup

- Node.js `>= 20` (Node.js `24` recommended)
- Google Chrome, Chromium, or Microsoft Edge installed locally (or set `CHROME_PATH`)

```bash
npm install
npm run typecheck
npm run lint
npm run build
npm run test:coverage
```

## Guidelines

1. Keep each pull request focused on a single issue or rule improvement.
2. Separate **objective defects** (`category: "defect"`) from **design recommendations** (`category: "recommendation"`).
3. Include unit tests in `tests/rules.test.ts` and, where applicable, update `examples/fixtures/`.
4. Follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`).
5. Disclose significant AI assistance in your PR description.
