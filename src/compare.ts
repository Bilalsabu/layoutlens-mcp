import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import type { CompareResult } from "./types.js";

/**
 * Compares two PNG screenshots pixel-by-pixel and writes a diff heatmap PNG.
 */
export function compareScreenshots(
  baselinePath: string,
  currentPath: string,
  options: { diffPath?: string; threshold?: number; maxDiffPercent?: number } = {},
): CompareResult {
  const baseline = PNG.sync.read(readFileSync(baselinePath));
  const current = PNG.sync.read(readFileSync(currentPath));

  if (baseline.width !== current.width || baseline.height !== current.height) {
    throw new Error(
      `Image dimensions do not match: baseline (${baseline.width}x${baseline.height}) vs current (${current.width}x${current.height})`,
    );
  }

  const { width, height } = baseline;
  const diff = new PNG({ width, height });
  const threshold = options.threshold ?? 0.1;

  const diffPixels = pixelmatch(
    baseline.data,
    current.data,
    diff.data,
    width,
    height,
    { threshold },
  );

  const totalPixels = width * height;
  const diffPercent = Math.round((diffPixels / Math.max(totalPixels, 1)) * 10000) / 100;
  const diffPath = options.diffPath ?? path.resolve("diff.png");
  mkdirSync(path.dirname(diffPath), { recursive: true });
  writeFileSync(diffPath, PNG.sync.write(diff));

  const maxDiffPercent = options.maxDiffPercent ?? 0.1;
  return {
    baselinePath: path.resolve(baselinePath),
    currentPath: path.resolve(currentPath),
    diffPath,
    width,
    height,
    totalPixels,
    diffPixels,
    diffPercent,
    threshold,
    passed: diffPercent <= maxDiffPercent,
  };
}
