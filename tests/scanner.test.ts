import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, findBrowserExecutable } from "../src/config.js";
import { createLayoutLensServer } from "../src/mcp.js";
import { scanUrl } from "../src/scanner.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("scanner e2e (real browser)", () => {
  const browserPath = findBrowserExecutable();

  it.skipIf(!browserPath)(
    "detects intentional defects on buggy-site.html and scores clean-site.html higher",
    async () => {
      const outBuggy = mkdtempSync(path.join(os.tmpdir(), "layoutlens-buggy-"));
      const outClean = mkdtempSync(path.join(os.tmpdir(), "layoutlens-clean-"));
      tempDirs.push(outBuggy, outClean);

      const buggyPath = path.resolve("examples/fixtures/buggy-site.html");
      const cleanPath = path.resolve("examples/fixtures/clean-site.html");
      const buggyUrl = `file:///${buggyPath.replace(/\\/g, "/")}`;
      const cleanUrl = `file:///${cleanPath.replace(/\\/g, "/")}`;

      const buggyReport = await scanUrl(buggyUrl, {
        ...DEFAULT_CONFIG,
        viewports: [{ name: "desktop", width: 1280, height: 720 }],
        outputDir: outBuggy,
      });

      const rules = new Set(buggyReport.issues.map((i) => i.rule));
      expect(rules.has("horizontal-overflow")).toBe(true);
      expect(rules.has("overlapping-elements")).toBe(true);
      expect(rules.has("text-clipping")).toBe(true);
      expect(buggyReport.summary.defects).toBeGreaterThanOrEqual(3);
      expect(existsSync(buggyReport.artifacts.baselineScreenshot!)).toBe(true);
      expect(existsSync(buggyReport.artifacts.annotatedScreenshot!)).toBe(true);

      const cleanReport = await scanUrl(cleanUrl, {
        ...DEFAULT_CONFIG,
        viewports: [{ name: "desktop", width: 1280, height: 720 }],
        outputDir: outClean,
      });

      expect(cleanReport.score).toBeGreaterThan(buggyReport.score);
    },
  );

  it("rejects unsupported URL schemes and creates MCP server", async () => {
    await expect(scanUrl("ftp://example.com", DEFAULT_CONFIG)).rejects.toThrow(
      /Unsupported URL scheme/,
    );
    const server = createLayoutLensServer();
    expect(server).toBeDefined();
  });
});
