import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { renderHtmlReport, renderMarkdownReport, writeReports } from "../src/reporter.js";
import type { ScanReport } from "../src/types.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

const SAMPLE_REPORT: ScanReport = {
  tool: "layoutlens-mcp",
  version: "0.1.0",
  url: "http://localhost:3000",
  scannedAt: "2026-12-30T10:00:00.000Z",
  durationMs: 420,
  viewports: [{ name: "desktop", width: 1440, height: 900 }],
  score: 80,
  summary: {
    total: 1,
    defects: 1,
    recommendations: 0,
    bySeverity: { critical: 1, high: 0, medium: 0, low: 0 },
  },
  tokens: {
    colors: ["#111827"],
    backgroundColors: ["#ffffff"],
    fontFamilies: ["Inter"],
    fontSizes: ["16px"],
    borderRadii: ["8px"],
    spacingValues: ["16px"],
  },
  issues: [
    {
      id: "desktop-overflow-1",
      rule: "horizontal-overflow",
      category: "defect",
      severity: "critical",
      selector: "document",
      message: "Horizontal overflow of 120px",
      reasoning: "scrollWidth > clientWidth",
      suggestedFix: "Add max-width: 100%",
      viewport: "desktop",
    },
  ],
  artifacts: {},
};

describe("reporter", () => {
  it("renders markdown and HTML and writes all three formats", () => {
    const md = renderMarkdownReport(SAMPLE_REPORT);
    expect(md).toContain("horizontal-overflow");
    expect(md).toContain("80 / 100");

    const html = renderHtmlReport(SAMPLE_REPORT);
    expect(html).toContain("LayoutLens Audit Report");
    expect(html).toContain("Horizontal overflow of 120px");

    const dir = mkdtempSync(path.join(os.tmpdir(), "layoutlens-rep-"));
    tempDirs.push(dir);
    const files = writeReports(SAMPLE_REPORT, dir);
    expect(existsSync(files.jsonPath)).toBe(true);
    expect(existsSync(files.markdownPath)).toBe(true);
    expect(existsSync(files.htmlPath)).toBe(true);
    expect(JSON.parse(readFileSync(files.jsonPath, "utf8")).score).toBe(80);
  });
});
