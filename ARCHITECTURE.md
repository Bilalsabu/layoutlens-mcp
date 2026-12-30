# Architecture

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

- **Objective defects (`defect`):** `horizontal-overflow`, `overlapping-elements`, `text-clipping`, `a11y-*`
- **Consistency recommendations (`recommendation`):** `typography-hierarchy`, `spacing-inconsistency`, `button-inconsistency`, `border-radius-inconsistency`, `color-palette-spread`
