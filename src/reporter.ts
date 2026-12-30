import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ScanReport } from "./types.js";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderMarkdownReport(report: ScanReport): string {
  const lines: string[] = [
    `# LayoutLens Audit Report`,
    "",
    `- **Target:** \`${report.url}\``,
    `- **Scanned:** \`${report.scannedAt}\``,
    `- **Duration:** \`${report.durationMs} ms\``,
    `- **Score:** **${report.score} / 100**`,
    `- **Findings:** ${report.summary.total} (${report.summary.defects} defects, ${report.summary.recommendations} recommendations)`,
    "",
    "## Summary by Severity",
    "",
    "| Critical | High | Medium | Low |",
    "| ---: | ---: | ---: | ---: |",
    `| ${report.summary.bySeverity.critical} | ${report.summary.bySeverity.high} | ${report.summary.bySeverity.medium} | ${report.summary.bySeverity.low} |`,
    "",
    "## Extracted Design Tokens",
    "",
    `- **Font families (${report.tokens.fontFamilies.length}):** ${report.tokens.fontFamilies.join(", ") || "none"}`,
    `- **Font sizes (${report.tokens.fontSizes.length}):** ${report.tokens.fontSizes.join(", ") || "none"}`,
    `- **Border radii (${report.tokens.borderRadii.length}):** ${report.tokens.borderRadii.join(", ") || "none"}`,
    `- **Spacing values (${report.tokens.spacingValues.length}):** ${report.tokens.spacingValues.slice(0, 12).join(", ") || "none"}`,
    "",
    "## Issues",
    "",
  ];

  if (report.issues.length === 0) {
    lines.push("No layout defects or consistency issues detected.");
  } else {
    lines.push("| Severity | Type | Rule | Viewport | Selector | Message |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const issue of report.issues) {
      lines.push(
        `| ${issue.severity} | ${issue.category} | \`${issue.rule}\` | ${issue.viewport} | \`${issue.selector}\` | ${issue.message} |`,
      );
    }
  }

  return lines.join("\n") + "\n";
}

export function renderHtmlReport(report: ScanReport): string {
  const rows = report.issues
    .map(
      (i) => `<tr>
  <td><span class="badge ${i.severity}">${escapeHtml(i.severity)}</span></td>
  <td>${escapeHtml(i.category)}</td>
  <td><code>${escapeHtml(i.rule)}</code></td>
  <td>${escapeHtml(i.viewport)}</td>
  <td><code>${escapeHtml(i.selector)}</code></td>
  <td><strong>${escapeHtml(i.message)}</strong><div class="meta">${escapeHtml(i.reasoning)}</div><div class="fix">Fix: ${escapeHtml(i.suggestedFix)}</div></td>
</tr>`,
    )
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>LayoutLens Report — ${escapeHtml(report.url)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem auto; max-width: 1120px; color: #111827; padding: 0 1rem; }
    header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 1px solid #e5e7eb; padding-bottom: 1rem; }
    .score { font-size: 2rem; font-weight: 700; }
    .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem; margin: 1.5rem 0; }
    .card { border: 1px solid #e5e7eb; border-radius: 8px; padding: 1rem; }
    .card label { font-size: 0.75rem; color: #6b7280; text-transform: uppercase; }
    .card .val { font-size: 1.5rem; font-weight: 600; margin-top: 0.25rem; }
    table { width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 0.9rem; }
    th, td { text-align: left; border-bottom: 1px solid #e5e7eb; padding: 0.75rem 0.5rem; vertical-align: top; }
    code { background: #f3f4f6; padding: 0.1rem 0.35rem; border-radius: 4px; font-size: 0.85em; }
    .badge { display: inline-block; padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; }
    .critical { background: #fee2e2; color: #991b1b; }
    .high { background: #ffedd5; color: #9a3412; }
    .medium { background: #fef3c7; color: #92400e; }
    .low { background: #e0f2fe; color: #075985; }
    .meta { color: #4b5563; font-size: 0.82rem; margin-top: 0.25rem; }
    .fix { color: #065f46; font-size: 0.82rem; margin-top: 0.25rem; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1 style="margin:0;">LayoutLens Audit Report</h1>
      <div class="meta">${escapeHtml(report.url)} · ${escapeHtml(report.scannedAt)} · ${report.durationMs} ms</div>
    </div>
    <div class="score">${report.score}/100</div>
  </header>
  <section class="cards">
    <div class="card"><label>Total Findings</label><div class="val">${report.summary.total}</div></div>
    <div class="card"><label>Objective Defects</label><div class="val">${report.summary.defects}</div></div>
    <div class="card"><label>Recommendations</label><div class="val">${report.summary.recommendations}</div></div>
    <div class="card"><label>Font Families</label><div class="val">${report.tokens.fontFamilies.length}</div></div>
  </section>
  <table>
    <thead><tr><th>Severity</th><th>Category</th><th>Rule</th><th>Viewport</th><th>Selector</th><th>Details</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="6">No issues detected.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

export function writeReports(
  report: ScanReport,
  outputDir: string,
): { jsonPath: string; markdownPath: string; htmlPath: string } {
  mkdirSync(outputDir, { recursive: true });
  const jsonPath = path.join(outputDir, "report.json");
  const markdownPath = path.join(outputDir, "report.md");
  const htmlPath = path.join(outputDir, "report.html");

  writeFileSync(jsonPath, JSON.stringify(report, null, 2), "utf8");
  writeFileSync(markdownPath, renderMarkdownReport(report), "utf8");
  writeFileSync(htmlPath, renderHtmlReport(report), "utf8");

  return { jsonPath, markdownPath, htmlPath };
}
