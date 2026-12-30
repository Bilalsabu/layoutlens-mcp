import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { LayoutLensConfig } from "./types.js";

export const ViewportSchema = z.object({
  name: z.string().min(1),
  width: z.number().int().min(320).max(3840),
  height: z.number().int().min(320).max(2160),
});

export const ConfigSchema = z.object({
  viewports: z
    .array(ViewportSchema)
    .min(1)
    .default([
      { name: "desktop", width: 1440, height: 900 },
      { name: "mobile", width: 390, height: 844 },
    ]),
  spacingBasePx: z.number().int().min(2).max(16).default(4),
  maxFontFamilies: z.number().int().min(1).max(10).default(2),
  maxBorderRadii: z.number().int().min(1).max(12).default(4),
  maxColors: z.number().int().min(2).max(40).default(12),
  maxButtonHeightDeltaPx: z.number().min(0).max(32).default(4),
  runAccessibility: z.boolean().default(true),
  annotate: z.boolean().default(true),
  outputDir: z.string().min(1).default("./reports"),
  timeoutMs: z.number().int().min(3000).max(120_000).default(20_000),
  chromePath: z.string().min(1).optional(),
});

export const DEFAULT_CONFIG: LayoutLensConfig = ConfigSchema.parse({});

export function loadConfig(
  cwd: string,
  overrides: Partial<LayoutLensConfig> = {},
): LayoutLensConfig {
  const candidates = [".layoutlensrc.json", "layoutlens.config.json"];
  let fileData: Record<string, unknown> = {};

  for (const name of candidates) {
    const filePath = path.join(cwd, name);
    if (existsSync(filePath)) {
      const parsed: unknown = JSON.parse(readFileSync(filePath, "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        fileData = parsed as Record<string, unknown>;
      } else {
        throw new Error(`Invalid config object in ${name}`);
      }
      break;
    }
  }

  const merged = {
    ...fileData,
    ...Object.fromEntries(
      Object.entries(overrides).filter(([, value]) => value !== undefined),
    ),
  };
  return ConfigSchema.parse(merged);
}

/**
 * Finds an installed Chromium/Chrome/Edge executable on Windows, macOS, or Linux.
 */
export function findBrowserExecutable(explicitPath?: string): string | undefined {
  const candidates = [
    explicitPath,
    process.env.CHROME_PATH,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter((v): v is string => Boolean(v));

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}
