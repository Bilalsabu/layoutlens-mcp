import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config.js";
import {
  computeQualityScore,
  evaluateSnapshot,
  extractDesignTokens,
  mapAxeViolations,
} from "../src/rules.js";
import type { DomSnapshot, DomSnapshotElement } from "../src/types.js";

function makeEl(overrides: Partial<DomSnapshotElement>): DomSnapshotElement {
  return {
    selector: "div.box",
    tag: "div",
    text: "Sample",
    bounds: { x: 0, y: 0, width: 100, height: 40 },
    overflow: "visible",
    scrollWidth: 100,
    clientWidth: 100,
    scrollHeight: 40,
    clientHeight: 40,
    fontFamily: "Inter, sans-serif",
    fontSizePx: 16,
    lineHeightPx: 24,
    color: "rgb(17, 24, 39)",
    backgroundColor: "rgb(255, 255, 255)",
    borderRadius: "8px",
    paddingTop: 8,
    paddingRight: 8,
    paddingBottom: 8,
    paddingLeft: 8,
    marginTop: 0,
    marginBottom: 0,
    isInteractive: false,
    isVisible: true,
    ...overrides,
  };
}

describe("rules engine", () => {
  it("detects overflow, overlap, clipping, heading inversion, button drift, and off-grid spacing", () => {
    const snapshot: DomSnapshot = {
      viewport: { name: "desktop", width: 1280, height: 720 },
      documentScrollWidth: 1500,
      documentClientWidth: 1280,
      elements: [
        makeEl({ selector: "h1", tag: "h1", fontSizePx: 20 }),
        makeEl({ selector: "h2", tag: "h2", fontSizePx: 30 }),
        makeEl({
          selector: "p.clip",
          tag: "p",
          overflow: "hidden",
          scrollWidth: 260,
          clientWidth: 120,
        }),
        makeEl({
          selector: "button.a",
          tag: "button",
          isInteractive: true,
          bounds: { x: 10, y: 10, width: 100, height: 32 },
          borderRadius: "2px",
          paddingTop: 5,
        }),
        makeEl({
          selector: "button.b",
          tag: "button",
          isInteractive: true,
          bounds: { x: 40, y: 14, width: 100, height: 52 },
          borderRadius: "10px",
        }),
        makeEl({
          selector: "button.c",
          tag: "button",
          isInteractive: true,
          bounds: { x: 250, y: 14, width: 100, height: 36 },
          borderRadius: "99px",
        }),
      ],
    };

    const issues = evaluateSnapshot(snapshot, DEFAULT_CONFIG);
    const rules = new Set(issues.map((i) => i.rule));
    expect(rules.has("horizontal-overflow")).toBe(true);
    expect(rules.has("overlapping-elements")).toBe(true);
    expect(rules.has("text-clipping")).toBe(true);
    expect(rules.has("typography-hierarchy")).toBe(true);
    expect(rules.has("button-inconsistency")).toBe(true);
    expect(rules.has("spacing-inconsistency")).toBe(true);
    expect(computeQualityScore(issues)).toBeLessThan(80);
  });

  it("extracts design tokens and maps axe violations accurately", () => {
    const snap: DomSnapshot = {
      viewport: { name: "desktop", width: 1440, height: 900 },
      documentScrollWidth: 1440,
      documentClientWidth: 1440,
      elements: [makeEl({}), makeEl({ fontFamily: "Georgia, serif", borderRadius: "4px" })],
    };
    const tokens = extractDesignTokens([snap]);
    expect(tokens.fontFamilies).toEqual(["Georgia", "Inter"]);
    expect(tokens.borderRadii).toEqual(["4px", "8px"]);

    const mapped = mapAxeViolations(
      [
        {
          id: "image-alt",
          impact: "critical",
          description: "Images must have alternate text",
          help: "Images must have alt text",
          helpUrl: "https://dequeuniversity.com/rules/axe/4.10/image-alt",
          selectors: ["img"],
        },
      ],
      "desktop",
    );
    expect(mapped[0]?.severity).toBe("critical");
    expect(mapped[0]?.category).toBe("defect");
  });

  it("flags font-family, border-radius, and color palette budget drift", () => {
    const snap: DomSnapshot = {
      viewport: { name: "desktop", width: 1280, height: 720 },
      documentScrollWidth: 1280,
      documentClientWidth: 1280,
      elements: [
        makeEl({ fontFamily: "A, sans-serif", borderRadius: "2px", color: "rgb(1,1,1)" }),
        makeEl({ fontFamily: "B, sans-serif", borderRadius: "4px", color: "rgb(2,2,2)" }),
        makeEl({ fontFamily: "C, sans-serif", borderRadius: "6px", color: "rgb(3,3,3)" }),
        makeEl({ fontFamily: "C, sans-serif", borderRadius: "8px", color: "rgb(4,4,4)" }),
        makeEl({ fontFamily: "C, sans-serif", borderRadius: "12px", color: "rgb(5,5,5)" }),
      ],
    };
    const issues = evaluateSnapshot(snap, {
      ...DEFAULT_CONFIG,
      maxFontFamilies: 2,
      maxBorderRadii: 3,
      maxColors: 3,
    });
    const rules = new Set(issues.map((i) => i.rule));
    expect(rules.has("typography-hierarchy")).toBe(true);
    expect(rules.has("border-radius-inconsistency")).toBe(true);
    expect(rules.has("color-palette-spread")).toBe(true);
  });
});
