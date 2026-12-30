import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { chromium } from "playwright-core";
import { findBrowserExecutable } from "./config.js";
import {
  computeQualityScore,
  evaluateSnapshot,
  extractDesignTokens,
  mapAxeViolations,
} from "./rules.js";
import type {
  AccessibilityViolationSummary,
  AuditIssue,
  DomSnapshot,
  IssueSeverity,
  LayoutLensConfig,
  ScanReport,
} from "./types.js";

const require = createRequire(import.meta.url);

function loadAxeSource(): string {
  const axePath = require.resolve("axe-core/axe.min.js");
  return readFileSync(axePath, "utf8");
}

function assertAllowedUrl(targetUrl: string): string {
  const trimmed = targetUrl.trim();
  if (/^https?:\/\//i.test(trimmed) || /^file:\/\//i.test(trimmed)) {
    return trimmed;
  }
  throw new Error(
    `Unsupported URL scheme: "${targetUrl}". Use http://, https://, or file://.`,
  );
}

/**
 * Launches headless Chromium/Chrome/Edge and runs deterministic layout,
 * design consistency, accessibility (axe-core), and annotation checks.
 */
export async function scanUrl(
  targetUrl: string,
  config: LayoutLensConfig,
): Promise<ScanReport> {
  const url = assertAllowedUrl(targetUrl);
  const start = performance.now();
  const executablePath = findBrowserExecutable(config.chromePath);
  if (!executablePath) {
    throw new Error(
      "No Chrome/Chromium/Edge executable found. Set CHROME_PATH or install Google Chrome.",
    );
  }

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const allIssues: AuditIssue[] = [];
  const snapshots: DomSnapshot[] = [];
  const artifacts: ScanReport["artifacts"] = {};

  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(config.timeoutMs);

    const axeSource = config.runAccessibility ? loadAxeSource() : null;
    mkdirSync(config.outputDir, { recursive: true });

    for (let i = 0; i < config.viewports.length; i++) {
      const vp = config.viewports[i]!;
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(150);

      const snapshot = (await page.evaluate((viewport) => {
        const makeSelector = (el: Element): string => {
          if (el.id) return `#${el.id}`;
          const classes = [...el.classList]
            .slice(0, 2)
            .map((c) => `.${c}`)
            .join("");
          const tag = el.tagName.toLowerCase();
          return classes ? `${tag}${classes}` : tag;
        };

        const tags = [
          "h1",
          "h2",
          "h3",
          "p",
          "a",
          "button",
          "input",
          "select",
          "textarea",
          "div",
          "section",
          "article",
          "header",
          "footer",
          "nav",
          "main",
          "span",
          "img",
        ];

        const nodes = [...document.querySelectorAll(tags.join(","))].slice(
          0,
          400,
        );
        const elements = nodes.map((el) => {
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          const tag = el.tagName.toLowerCase();
          const isVisible =
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            parseFloat(style.opacity || "1") > 0 &&
            rect.width > 0 &&
            rect.height > 0;
          const isInteractive =
            ["a", "button", "input", "select", "textarea"].includes(tag) ||
            el.getAttribute("role") === "button";

          return {
            selector: makeSelector(el),
            tag,
            text: (el.textContent || "").trim().slice(0, 120),
            bounds: {
              x: rect.x + window.scrollX,
              y: rect.y + window.scrollY,
              width: rect.width,
              height: rect.height,
            },
            overflow: style.overflow,
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight,
            fontFamily: style.fontFamily,
            fontSizePx: parseFloat(style.fontSize || "0"),
            lineHeightPx: parseFloat(style.lineHeight || "0"),
            color: style.color,
            backgroundColor: style.backgroundColor,
            borderRadius: style.borderRadius,
            paddingTop: parseFloat(style.paddingTop || "0"),
            paddingRight: parseFloat(style.paddingRight || "0"),
            paddingBottom: parseFloat(style.paddingBottom || "0"),
            paddingLeft: parseFloat(style.paddingLeft || "0"),
            marginTop: parseFloat(style.marginTop || "0"),
            marginBottom: parseFloat(style.marginBottom || "0"),
            isInteractive,
            isVisible,
          };
        });

        return {
          viewport,
          documentScrollWidth: document.documentElement.scrollWidth,
          documentClientWidth: document.documentElement.clientWidth,
          elements,
        };
      }, vp)) as DomSnapshot;

      snapshots.push(snapshot);
      const vpIssues = evaluateSnapshot(snapshot, config);

      if (axeSource) {
        await page.addScriptTag({ content: axeSource });
        const axeResults = (await page.evaluate(async () => {
          const axe = (
            window as unknown as {
              axe: {
                run: () => Promise<{
                  violations: Array<{
                    id: string;
                    impact?: string | null;
                    description: string;
                    help: string;
                    helpUrl: string;
                    nodes: Array<{ target: string[] }>;
                  }>;
                }>;
              };
            }
          ).axe;
          const result = await axe.run();
          return result.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            description: v.description,
            help: v.help,
            helpUrl: v.helpUrl,
            selectors: v.nodes.map((n) => n.target.join(" ")),
          }));
        })) as AccessibilityViolationSummary[];
        vpIssues.push(...mapAxeViolations(axeResults, vp.name));
      }

      allIssues.push(...vpIssues);

      // Capture baseline + annotated screenshot for the first viewport
      if (i === 0) {
        const baselinePath = path.join(config.outputDir, "baseline.png");
        await page.screenshot({ path: baselinePath, fullPage: true });
        artifacts.baselineScreenshot = baselinePath;

        if (config.annotate) {
          const boxes = vpIssues
            .filter((issue) => issue.bounds && issue.bounds.width > 0)
            .slice(0, 40)
            .map((issue) => ({
              bounds: issue.bounds!,
              label: `${issue.severity.toUpperCase()}: ${issue.rule}`,
              color:
                issue.category === "defect" ? "#dc2626" : "#d97706",
            }));

          await page.evaluate((overlays) => {
            const layer = document.createElement("div");
            layer.id = "__layoutlens_overlay";
            layer.style.position = "absolute";
            layer.style.top = "0";
            layer.style.left = "0";
            layer.style.width = "100%";
            layer.style.height = `${document.documentElement.scrollHeight}px`;
            layer.style.pointerEvents = "none";
            layer.style.zIndex = "2147483647";

            for (const item of overlays) {
              const box = document.createElement("div");
              box.style.position = "absolute";
              box.style.left = `${item.bounds.x}px`;
              box.style.top = `${item.bounds.y}px`;
              box.style.width = `${item.bounds.width}px`;
              box.style.height = `${item.bounds.height}px`;
              box.style.border = `2px solid ${item.color}`;
              box.style.background = `${item.color}18`;
              box.style.boxSizing = "border-box";

              const tag = document.createElement("span");
              tag.textContent = item.label;
              tag.style.position = "absolute";
              tag.style.top = "-18px";
              tag.style.left = "0";
              tag.style.background = item.color;
              tag.style.color = "#ffffff";
              tag.style.font = "600 10px/14px system-ui, sans-serif";
              tag.style.padding = "1px 4px";
              tag.style.whiteSpace = "nowrap";
              box.appendChild(tag);
              layer.appendChild(box);
            }
            document.body.appendChild(layer);
          }, boxes);

          const annotatedPath = path.join(config.outputDir, "annotated.png");
          await page.screenshot({ path: annotatedPath, fullPage: true });
          artifacts.annotatedScreenshot = annotatedPath;
        }
      }
    }
  } finally {
    await browser.close();
  }

  const bySeverity: Record<IssueSeverity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  let defects = 0;
  let recommendations = 0;

  for (const issue of allIssues) {
    bySeverity[issue.severity]++;
    if (issue.category === "defect") defects++;
    else recommendations++;
  }

  return {
    tool: "layoutlens-mcp",
    version: "0.1.0",
    url,
    scannedAt: new Date().toISOString(),
    durationMs: Math.round((performance.now() - start) * 100) / 100,
    viewports: config.viewports,
    score: computeQualityScore(allIssues),
    summary: {
      total: allIssues.length,
      defects,
      recommendations,
      bySeverity,
    },
    tokens: extractDesignTokens(snapshots),
    issues: allIssues,
    artifacts,
  };
}
