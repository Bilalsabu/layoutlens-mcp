import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, findBrowserExecutable, loadConfig } from "../src/config.js";

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("config", () => {
  it("loads defaults when no config file exists", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "layoutlens-cfg-"));
    tempDirs.push(dir);
    const cfg = loadConfig(dir);
    expect(cfg.spacingBasePx).toBe(DEFAULT_CONFIG.spacingBasePx);
    expect(cfg.viewports).toHaveLength(2);
  });

  it("merges .layoutlensrc.json with explicit overrides", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "layoutlens-cfg-"));
    tempDirs.push(dir);
    writeFileSync(
      path.join(dir, ".layoutlensrc.json"),
      JSON.stringify({ spacingBasePx: 8, maxFontFamilies: 3 }),
    );
    const cfg = loadConfig(dir, { maxFontFamilies: 1 });
    expect(cfg.spacingBasePx).toBe(8);
    expect(cfg.maxFontFamilies).toBe(1);
  });

  it("throws on non-object config file", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "layoutlens-cfg-"));
    tempDirs.push(dir);
    writeFileSync(path.join(dir, ".layoutlensrc.json"), JSON.stringify(["bad"]));
    expect(() => loadConfig(dir)).toThrow(/Invalid config object/);
  });

  it("supports explicit browser executable override safely", () => {
    expect(findBrowserExecutable("C:\\definitely\\missing\\chrome.exe")).toBeDefined();
  });
});
