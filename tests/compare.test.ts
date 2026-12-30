import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { PNG } from "pngjs";
import { afterEach, describe, expect, it } from "vitest";
import { compareScreenshots } from "../src/compare.js";

const tempDirs: string[] = [];

function writeSolidPng(filePath: string, width: number, height: number, r: number, g: number, b: number) {
  const png = new PNG({ width, height });
  for (let i = 0; i < png.data.length; i += 4) {
    png.data[i] = r;
    png.data[i + 1] = g;
    png.data[i + 2] = b;
    png.data[i + 3] = 255;
  }
  writeFileSync(filePath, PNG.sync.write(png));
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("compareScreenshots", () => {
  it("reports zero diff for identical images and detects changed images", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "layoutlens-cmp-"));
    tempDirs.push(dir);
    const a = path.join(dir, "a.png");
    const b = path.join(dir, "b.png");
    const c = path.join(dir, "c.png");
    const diff1 = path.join(dir, "diff1.png");
    const diff2 = path.join(dir, "diff2.png");

    writeSolidPng(a, 10, 10, 255, 255, 255);
    writeSolidPng(b, 10, 10, 255, 255, 255);
    writeSolidPng(c, 10, 10, 0, 0, 0);

    const same = compareScreenshots(a, b, { diffPath: diff1 });
    expect(same.passed).toBe(true);
    expect(same.diffPixels).toBe(0);

    const changed = compareScreenshots(a, c, { diffPath: diff2 });
    expect(changed.passed).toBe(false);
    expect(changed.diffPixels).toBe(100);
    expect(changed.diffPercent).toBe(100);
  });

  it("throws on mismatched image dimensions", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "layoutlens-cmp-"));
    tempDirs.push(dir);
    const a = path.join(dir, "a.png");
    const b = path.join(dir, "b.png");
    writeSolidPng(a, 10, 10, 255, 255, 255);
    writeSolidPng(b, 12, 10, 255, 255, 255);

    expect(() => compareScreenshots(a, b)).toThrow(/dimensions do not match/);
  });
});
