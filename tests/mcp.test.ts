import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { PNG } from "pngjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createLayoutLensServer } from "../src/mcp.js";
import { RULE_CATALOG } from "../src/rules.js";

describe("MCP tool calls", () => {
  let client: Client;
  let server: ReturnType<typeof createLayoutLensServer>;
  let dir: string;

  beforeEach(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "layoutlens-mcp-"));
    server = createLayoutLensServer(dir);
    client = new Client({ name: "layoutlens-test", version: "1.0.0" });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    await client.connect(clientSide);
  });

  afterEach(async () => {
    try {
      await Promise.all([client.close(), server.close()]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  async function call(name: string, args: Record<string, unknown>) {
    const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
    expect(result.isError).not.toBe(true);
    const [block] = result.content;
    if (block?.type !== "text") throw new Error("Expected a text response");
    return JSON.parse(block.text);
  }

  it("returns the rule catalog via list_rules", async () => {
    expect(await call("list_rules", {})).toEqual(RULE_CATALOG);
  });

  it("compares screenshots and honors the requested diff path and tolerance", async () => {
    const baselinePath = path.join(dir, "baseline.png");
    const currentPath = path.join(dir, "current.png");
    const diffPath = path.join(dir, "diff.png");
    const image = new PNG({ width: 2, height: 2 });
    image.data.fill(255);
    writeFileSync(baselinePath, PNG.sync.write(image));
    image.data.fill(0, 0, 3);
    writeFileSync(currentPath, PNG.sync.write(image));

    const args = { baselinePath, currentPath, diffPath };
    expect(await call("compare_screenshots", args)).toMatchObject({
      diffPath,
      diffPixels: 1,
      diffPercent: 25,
      passed: false,
    });
    expect(existsSync(diffPath)).toBe(true);
    expect(await call("compare_screenshots", { ...args, maxDiffPercent: 25 })).toMatchObject({
      passed: true,
    });
  });
});
