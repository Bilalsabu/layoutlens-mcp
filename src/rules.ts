import type {
  AccessibilityViolationSummary,
  AuditIssue,
  BoundingBox,
  DesignTokens,
  DomSnapshot,
  IssueSeverity,
  LayoutLensConfig,
} from "./types.js";

export const RULE_CATALOG = [
  {
    id: "horizontal-overflow",
    category: "defect",
    severity: "critical",
    description: "Detects pages wider than the tested viewport causing horizontal scrolling.",
  },
  {
    id: "overlapping-elements",
    category: "defect",
    severity: "high",
    description: "Detects visible interactive elements whose bounding boxes overlap.",
  },
  {
    id: "text-clipping",
    category: "defect",
    severity: "high",
    description: "Detects text clipped inside containers with overflow hidden or clip.",
  },
  {
    id: "a11y-violation",
    category: "defect",
    severity: "high",
    description: "WCAG accessibility violations reported by axe-core.",
  },
  {
    id: "typography-hierarchy",
    category: "recommendation",
    severity: "medium",
    description: "Flags heading size inversions (e.g., h2 larger than h1) or excessive font families.",
  },
  {
    id: "spacing-inconsistency",
    category: "recommendation",
    severity: "low",
    description: "Flags padding values that drift off the configured base spacing grid.",
  },
  {
    id: "button-inconsistency",
    category: "recommendation",
    severity: "medium",
    description: "Flags inconsistent button heights or border radii across the page.",
  },
  {
    id: "border-radius-inconsistency",
    category: "recommendation",
    severity: "low",
    description: "Flags pages exceeding the configured number of distinct border-radius tokens.",
  },
  {
    id: "color-palette-spread",
    category: "recommendation",
    severity: "low",
    description: "Flags pages exceeding the configured unique color token budget.",
  },
] as const;

function intersectArea(a: BoundingBox, b: BoundingBox): number {
  const xOverlap = Math.max(
    0,
    Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
  );
  const yOverlap = Math.max(
    0,
    Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
  );
  return xOverlap * yOverlap;
}

function normalizeColor(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed === "transparent" || trimmed === "rgba(0, 0, 0, 0)") {
    return null;
  }
  return trimmed;
}

export function extractDesignTokens(snapshots: DomSnapshot[]): DesignTokens {
  const colors = new Set<string>();
  const backgroundColors = new Set<string>();
  const fontFamilies = new Set<string>();
  const fontSizes = new Set<string>();
  const borderRadii = new Set<string>();
  const spacingValues = new Set<string>();

  for (const snap of snapshots) {
    for (const el of snap.elements) {
      if (!el.isVisible) continue;
      const fg = normalizeColor(el.color);
      if (fg) colors.add(fg);
      const bg = normalizeColor(el.backgroundColor);
      if (bg) backgroundColors.add(bg);
      if (el.fontFamily) {
        const primary = el.fontFamily.split(",")[0]?.replace(/["']/g, "").trim();
        if (primary) fontFamilies.add(primary);
      }
      if (el.fontSizePx > 0) fontSizes.add(`${Math.round(el.fontSizePx * 10) / 10}px`);
      if (el.borderRadius && el.borderRadius !== "0px") {
        borderRadii.add(el.borderRadius);
      }
      for (const pad of [el.paddingTop, el.paddingRight, el.paddingBottom, el.paddingLeft]) {
        if (pad > 0) spacingValues.add(`${Math.round(pad)}px`);
      }
    }
  }

  return {
    colors: [...colors].sort(),
    backgroundColors: [...backgroundColors].sort(),
    fontFamilies: [...fontFamilies].sort(),
    fontSizes: [...fontSizes].sort((a, b) => parseFloat(a) - parseFloat(b)),
    borderRadii: [...borderRadii].sort(),
    spacingValues: [...spacingValues].sort((a, b) => parseFloat(a) - parseFloat(b)),
  };
}

/**
 * Deterministic rule engine evaluating a captured DOM snapshot.
 */
export function evaluateSnapshot(
  snapshot: DomSnapshot,
  config: LayoutLensConfig,
): AuditIssue[] {
  const issues: AuditIssue[] = [];
  const vp = snapshot.viewport.name;
  let seq = 1;
  const nextId = (rule: string) => `${vp}-${rule}-${seq++}`;

  // 1. Objective Defect: Horizontal overflow
  if (snapshot.documentScrollWidth > snapshot.documentClientWidth + 1) {
    const delta = snapshot.documentScrollWidth - snapshot.documentClientWidth;
    issues.push({
      id: nextId("horizontal-overflow"),
      rule: "horizontal-overflow",
      category: "defect",
      severity: "critical",
      selector: "document",
      message: `Horizontal overflow of ${Math.round(delta)}px detected at ${snapshot.viewport.width}px width.`,
      reasoning: `scrollWidth (${snapshot.documentScrollWidth}px) exceeds clientWidth (${snapshot.documentClientWidth}px).`,
      suggestedFix:
        "Constrain wide elements with max-width: 100%, replace fixed widths with responsive units, or review flex/grid min-width rules.",
      viewport: vp,
      evidence: {
        scrollWidth: snapshot.documentScrollWidth,
        clientWidth: snapshot.documentClientWidth,
        overflowPx: Math.round(delta),
      },
    });
  }

  const visible = snapshot.elements.filter(
    (el) => el.isVisible && el.bounds.width > 0 && el.bounds.height > 0,
  );

  // 2. Objective Defect: Overlapping interactive elements
  const interactive = visible.filter((el) => el.isInteractive);
  const reportedPairs = new Set<string>();
  for (let i = 0; i < interactive.length; i++) {
    for (let j = i + 1; j < interactive.length; j++) {
      const a = interactive[i]!;
      const b = interactive[j]!;
      if (a.selector.startsWith(b.selector) || b.selector.startsWith(a.selector)) {
        continue;
      }
      const area = intersectArea(a.bounds, b.bounds);
      const minArea = Math.min(
        a.bounds.width * a.bounds.height,
        b.bounds.width * b.bounds.height,
      );
      if (area > 4 && area / Math.max(minArea, 1) > 0.08) {
        const key = `${a.selector}|${b.selector}`;
        if (reportedPairs.has(key)) continue;
        reportedPairs.add(key);
        issues.push({
          id: nextId("overlapping-elements"),
          rule: "overlapping-elements",
          category: "defect",
          severity: "high",
          selector: a.selector,
          message: `Interactive elements overlap: "${a.selector}" and "${b.selector}".`,
          reasoning: `Bounding boxes overlap by ${Math.round(area)}px² (${Math.round((area / minArea) * 100)}% of the smaller element).`,
          suggestedFix:
            "Adjust layout flow, spacing, or positioning (avoid negative margins or colliding absolute coordinates).",
          viewport: vp,
          bounds: a.bounds,
          evidence: {
            otherSelector: b.selector,
            overlapPx2: Math.round(area),
          },
        });
      }
    }
  }

  // 3. Objective Defect: Text clipping
  for (const el of visible) {
    const clips = el.overflow === "hidden" || el.overflow === "clip";
    if (!clips || !el.text.trim()) continue;
    const widthClip = el.scrollWidth > el.clientWidth + 2;
    const heightClip = el.scrollHeight > el.clientHeight + 2;
    if (widthClip || heightClip) {
      issues.push({
        id: nextId("text-clipping"),
        rule: "text-clipping",
        category: "defect",
        severity: "high",
        selector: el.selector,
        message: `Text content is clipped inside "${el.selector}".`,
        reasoning: `Element uses overflow: ${el.overflow} while content (${el.scrollWidth}x${el.scrollHeight}) exceeds box (${el.clientWidth}x${el.clientHeight}).`,
        suggestedFix:
          "Allow text wrapping, remove fixed height/width constraints, or use intentional ellipsis truncation with a tooltip.",
        viewport: vp,
        bounds: el.bounds,
        evidence: {
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        },
      });
    }
  }

  // 4. Design Recommendation: Heading hierarchy
  const h1 = visible.find((el) => el.tag === "h1");
  const h2s = visible.filter((el) => el.tag === "h2");
  if (h1) {
    for (const h2 of h2s) {
      if (h2.fontSizePx > h1.fontSizePx) {
        issues.push({
          id: nextId("typography-hierarchy"),
          rule: "typography-hierarchy",
          category: "recommendation",
          severity: "medium",
          selector: h2.selector,
          message: `Heading hierarchy inverted: h2 (${h2.fontSizePx}px) is larger than h1 (${h1.fontSizePx}px).`,
          reasoning: "Primary page headings should visually outrank secondary headings for clear information hierarchy.",
          suggestedFix: "Increase h1 font-size or reduce h2 font-size to follow a consistent modular type scale.",
          viewport: vp,
          bounds: h2.bounds,
        });
      }
    }
  }

  // 5. Design Recommendation: Button height & radius consistency
  const buttons = visible.filter((el) => el.tag === "button");
  if (buttons.length >= 2) {
    const heights = buttons.map((b) => Math.round(b.bounds.height));
    const minH = Math.min(...heights);
    const maxH = Math.max(...heights);
    if (maxH - minH > config.maxButtonHeightDeltaPx) {
      issues.push({
        id: nextId("button-inconsistency"),
        rule: "button-inconsistency",
        category: "recommendation",
        severity: "medium",
        selector: buttons[0]!.selector,
        message: `Button heights vary by ${maxH - minH}px (${minH}px to ${maxH}px).`,
        reasoning: `Delta exceeds configured maxButtonHeightDeltaPx (${config.maxButtonHeightDeltaPx}px).`,
        suggestedFix: "Standardize button padding and line-height using shared size tokens (e.g., sm/md/lg).",
        viewport: vp,
        evidence: { minHeightPx: minH, maxHeightPx: maxH },
      });
    }

    const radii = [...new Set(buttons.map((b) => b.borderRadius))];
    if (radii.length > 2) {
      issues.push({
        id: nextId("button-inconsistency"),
        rule: "button-inconsistency",
        category: "recommendation",
        severity: "low",
        selector: buttons[0]!.selector,
        message: `Buttons use ${radii.length} different border-radius values (${radii.join(", ")}).`,
        reasoning: "Consistent corner rounding keeps interactive controls visually cohesive.",
        suggestedFix: "Consolidate buttons onto a single border-radius token.",
        viewport: vp,
        evidence: { radii },
      });
    }
  }

  // 6. Design Recommendation: Spacing grid drift
  const offGrid = visible.filter((el) => {
    const values = [el.paddingTop, el.paddingRight, el.paddingBottom, el.paddingLeft].filter(
      (v) => v > 0,
    );
    return values.some((v) => Math.abs(Math.round(v) % config.spacingBasePx) !== 0);
  });
  if (offGrid.length > 0) {
    issues.push({
      id: nextId("spacing-inconsistency"),
      rule: "spacing-inconsistency",
      category: "recommendation",
      severity: "low",
      selector: offGrid[0]!.selector,
      message: `${offGrid.length} element(s) use padding off the ${config.spacingBasePx}px spacing grid.`,
      reasoning: "Irregular spacing increments create subtle rhythm inconsistencies across components.",
      suggestedFix: `Snap padding values to multiples of ${config.spacingBasePx}px using design tokens.`,
      viewport: vp,
      bounds: offGrid[0]!.bounds,
      evidence: {
        count: offGrid.length,
        examples: offGrid.slice(0, 5).map((e) => e.selector),
      },
    });
  }

  // 7. Page-level token budgets (font families, border radii, colors)
  const tokens = extractDesignTokens([snapshot]);
  if (tokens.fontFamilies.length > config.maxFontFamilies) {
    issues.push({
      id: nextId("typography-hierarchy"),
      rule: "typography-hierarchy",
      category: "recommendation",
      severity: "low",
      selector: "document",
      message: `Detected ${tokens.fontFamilies.length} font families (limit: ${config.maxFontFamilies}).`,
      reasoning: `Fonts found: ${tokens.fontFamilies.join(", ")}.`,
      suggestedFix: "Limit typography to a primary sans/serif family plus an optional monospace font.",
      viewport: vp,
      evidence: { fontFamilies: tokens.fontFamilies },
    });
  }

  if (tokens.borderRadii.length > config.maxBorderRadii) {
    issues.push({
      id: nextId("border-radius-inconsistency"),
      rule: "border-radius-inconsistency",
      category: "recommendation",
      severity: "low",
      selector: "document",
      message: `Detected ${tokens.borderRadii.length} distinct border-radius values (limit: ${config.maxBorderRadii}).`,
      reasoning: `Values found: ${tokens.borderRadii.join(", ")}.`,
      suggestedFix: "Standardize on a small radius scale (e.g., 4px, 8px, 12px, 9999px).",
      viewport: vp,
      evidence: { borderRadii: tokens.borderRadii },
    });
  }

  if (tokens.colors.length > config.maxColors) {
    issues.push({
      id: nextId("color-palette-spread"),
      rule: "color-palette-spread",
      category: "recommendation",
      severity: "low",
      selector: "document",
      message: `Detected ${tokens.colors.length} distinct text colors (limit: ${config.maxColors}).`,
      reasoning: "Excessive color drift indicates hardcoded values outside the design token palette.",
      suggestedFix: "Consolidate foreground colors into semantic CSS custom properties.",
      viewport: vp,
      evidence: { count: tokens.colors.length },
    });
  }

  return issues;
}

export function mapAxeViolations(
  violations: AccessibilityViolationSummary[],
  viewportName: string,
): AuditIssue[] {
  return violations.map((v, index) => {
    const severity: IssueSeverity =
      v.impact === "critical"
        ? "critical"
        : v.impact === "serious"
          ? "high"
          : v.impact === "moderate"
            ? "medium"
            : "low";
    return {
      id: `${viewportName}-a11y-${index + 1}`,
      rule: `a11y-${v.id}`,
      category: "defect",
      severity,
      selector: v.selectors[0] ?? "document",
      message: v.help,
      reasoning: v.description,
      suggestedFix: `See WCAG guidance: ${v.helpUrl}`,
      viewport: viewportName,
      evidence: {
        nodes: v.selectors.slice(0, 5),
        helpUrl: v.helpUrl,
      },
    };
  });
}

export function computeQualityScore(issues: AuditIssue[]): number {
  const weights: Record<IssueSeverity, number> = {
    critical: 20,
    high: 10,
    medium: 5,
    low: 2,
  };
  const penalty = issues.reduce((sum, issue) => sum + weights[issue.severity], 0);
  return Math.max(0, Math.min(100, 100 - penalty));
}
