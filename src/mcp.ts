import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { compareScreenshots } from "./compare.js";
import { loadConfig } from "./config.js";
import { writeReports } from "./reporter.js";
import { RULE_CATALOG } from "./rules.js";
import { scanUrl } from "./scanner.js";

function jsonContent(value: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
  };
}

export function createLayoutLensServer(cwd: string = process.cwd()): McpServer {
  const server = new McpServer({
    name: "layoutlens-mcp",
    version: "0.1.0",
  });

  server.tool(
    "list_rules",
    "List all deterministic layout defect and design consistency rules.",
    {},
    async () => jsonContent(RULE_CATALOG),
  );

  server.tool(
    "scan_url",
    "Scan a local or authorized URL for layout defects, design inconsistencies, and accessibility violations.",
    {
      url: z.string().min(1).describe("http://, https://, or file:// URL to scan."),
      outputDir: z.string().optional().describe("Directory for report artifacts."),
      runAccessibility: z.boolean().optional(),
      annotate: z.boolean().optional(),
    },
    async ({ url, outputDir, runAccessibility, annotate }) => {
      const config = loadConfig(cwd, { outputDir, runAccessibility, annotate });
      const report = await scanUrl(url, config);
      const files = writeReports(report, config.outputDir);
      return jsonContent({ report, files });
    },
  );

  server.tool(
    "compare_screenshots",
    "Compare two PNG screenshots and emit a diff heatmap and mismatch percentage.",
    {
      baselinePath: z.string().min(1),
      currentPath: z.string().min(1),
      diffPath: z.string().optional(),
      threshold: z.number().min(0).max(1).optional(),
      maxDiffPercent: z.number().min(0).max(100).optional(),
    },
    async ({ baselinePath, currentPath, diffPath, threshold, maxDiffPercent }) => {
      const result = compareScreenshots(baselinePath, currentPath, {
        diffPath,
        threshold,
        maxDiffPercent,
      });
      return jsonContent(result);
    },
  );

  return server;
}

export async function startStdioServer(cwd: string = process.cwd()): Promise<void> {
  const server = createLayoutLensServer(cwd);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
