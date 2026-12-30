#!/usr/bin/env node
import { readFileSync } from "node:fs";
import path from "node:path";
import { compareScreenshots } from "./compare.js";
import { loadConfig } from "./config.js";
import { startStdioServer } from "./mcp.js";
import { renderMarkdownReport, writeReports } from "./reporter.js";
import { scanUrl } from "./scanner.js";
import type { ScanReport } from "./types.js";

function parseArgs(argv: string[]) {
  const positionals: string[] = [];
  const flags = new Map<string, string | boolean>();

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        flags.set(key, next);
        i++;
      } else {
        flags.set(key, true);
      }
    } else {
      positionals.push(token);
    }
  }
  return { command: positionals[0] ?? "help", args: positionals.slice(1), flags };
}

function getStr(flags: Map<string, string | boolean>, key: string): string | undefined {
  const v = flags.get(key);
  return typeof v === "string" ? v : undefined;
}

function printHelp(): void {
  console.log(`layoutlens-mcp v0.1.0 — Design engineering & visual audit CLI

Usage:
  layoutlens scan <url-or-file> [--out <dir>] [--no-a11y] [--no-annotate] [--json]
  layoutlens compare <baseline.png> <current.png> [--diff <path>] [--json]
  layoutlens report <report.json>
  layoutlens mcp

Options:
  --out <dir>      Output directory for HTML/JSON/Markdown/PNG artifacts
  --no-a11y        Skip axe-core accessibility audit
  --no-annotate    Skip annotated screenshot generation
  --json           Emit machine-readable JSON output
  --help           Show help`);
}

async function main(): Promise<void> {
  const parsed = parseArgs(process.argv.slice(2));
  const asJson = parsed.flags.get("json") === true;

  if (parsed.flags.get("help") === true || parsed.command === "help") {
    printHelp();
    return;
  }

  switch (parsed.command) {
    case "scan": {
      const rawTarget = parsed.args[0];
      if (!rawTarget) {
        throw new Error("Usage: layoutlens scan <url-or-local-html-file>");
      }
      const targetUrl = /^https?:\/\//i.test(rawTarget) || /^file:\/\//i.test(rawTarget)
        ? rawTarget
        : `file:///${path.resolve(rawTarget).replace(/\\/g, "/")}`;
      const config = loadConfig(process.cwd(), {
        outputDir: getStr(parsed.flags, "out"),
        runAccessibility: parsed.flags.get("no-a11y") === true ? false : undefined,
        annotate: parsed.flags.get("no-annotate") === true ? false : undefined,
      });
      const report = await scanUrl(targetUrl, config);
      const files = writeReports(report, config.outputDir);
      if (asJson) {
        console.log(JSON.stringify({ report, files }, null, 2));
      } else {
        console.log(`Scanned ${report.url} in ${report.durationMs} ms`);
        console.log(`  Score:   ${report.score} / 100`);
        console.log(
          `  Issues:  ${report.summary.total} (${report.summary.defects} defects, ${report.summary.recommendations} recommendations)`,
        );
        console.log(`  Reports: ${files.htmlPath}`);
        console.log(`           ${files.markdownPath}`);
        console.log(`           ${files.jsonPath}`);
        if (report.artifacts.annotatedScreenshot) {
          console.log(`  Image:   ${report.artifacts.annotatedScreenshot}`);
        }
      }
      break;
    }

    case "compare": {
      const [baseline, current] = parsed.args;
      if (!baseline || !current) {
        throw new Error("Usage: layoutlens compare <baseline.png> <current.png>");
      }
      const result = compareScreenshots(baseline, current, {
        diffPath: getStr(parsed.flags, "diff"),
      });
      if (asJson) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(
          `Diff: ${result.diffPixels} px (${result.diffPercent}%) -> ${result.passed ? "PASS" : "FAIL"}`,
        );
        console.log(`Saved diff image: ${result.diffPath}`);
      }
      if (!result.passed) process.exitCode = 1;
      break;
    }

    case "report": {
      const reportPath = parsed.args[0] ?? path.join("reports", "report.json");
      const data = JSON.parse(readFileSync(reportPath, "utf8")) as ScanReport;
      console.log(renderMarkdownReport(data));
      break;
    }

    case "mcp": {
      await startStdioServer(process.cwd());
      break;
    }

    default:
      console.error(`Unknown command: ${parsed.command}`);
      printHelp();
      process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
