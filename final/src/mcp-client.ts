import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { scrubUrlTokens } from "./storage.js";
import type {
  CrawlMarkdownArgs,
  CrawlScreenshotArgs,
  CrawlToolArgs,
  StorageGetArgs,
} from "./types.js";

export interface CrawlbaseMcpClientOptions {
  normalToken: string;
  jsToken?: string;
  timeoutMs?: number;
  command?: string;
  args?: string[];
}

export interface McpContentBlock {
  type: string;
  text?: string;
  data?: string;
  mimeType?: string;
}

export interface McpToolCallResult {
  isError?: boolean;
  content?: McpContentBlock[];
}

export function scrubSecrets(text: string, secrets: string[]): string {
  let out = scrubUrlTokens(text);
  for (const secret of secrets) {
    if (secret) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  return out;
}

export class CrawlbaseMcpClient {
  private readonly normalToken: string;
  private readonly jsToken: string;
  private readonly timeoutMs: number;
  private readonly command: string;
  private readonly args: string[];
  private client: Client | null = null;
  private transport: StdioClientTransport | null = null;

  constructor(options: CrawlbaseMcpClientOptions) {
    if (!options.normalToken?.trim()) {
      throw new Error("CRAWLBASE_TOKEN is required to start the Crawlbase MCP client.");
    }
    this.normalToken = options.normalToken.trim();
    this.jsToken = (options.jsToken ?? "").trim();
    this.timeoutMs = options.timeoutMs ?? 150_000;
    this.command = options.command ?? "npx";
    this.args = options.args ?? ["-y", "@crawlbase/mcp"];
  }

  async connect(): Promise<void> {
    if (this.client) return;
    this.transport = new StdioClientTransport({
      command: this.command,
      args: this.args,
      env: {
        CRAWLBASE_TOKEN: this.normalToken,
        CRAWLBASE_JS_TOKEN: this.jsToken,
      },
      stderr: "pipe",
    });
    this.client = new Client(
      { name: "trend-aware-agent-client", version: "1.0.0" },
      { capabilities: {} }
    );
    await this.client.connect(this.transport);
  }

  async close(): Promise<void> {
    const client = this.client;
    const transport = this.transport;
    this.client = null;
    this.transport = null;
    if (client) {
      await client.close().catch(() => {});
    }
    if (transport) {
      await transport.close().catch(() => {});
    }
  }

  private ensureConnected(): Client {
    if (!this.client) {
      throw new Error("CrawlbaseMcpClient is not connected. Call connect() first.");
    }
    return this.client;
  }

  async listTools() {
    const res = await this.ensureConnected().listTools();
    return res.tools;
  }

  async callToolRaw(name: string, args: Record<string, unknown>): Promise<McpToolCallResult> {
    const client = this.ensureConnected();
    const res = (await client.callTool(
      { name, arguments: args },
      undefined,
      { timeout: this.timeoutMs }
    )) as McpToolCallResult;
    return res;
  }

  extractText(result: McpToolCallResult): string {
    const raw = (result.content ?? [])
      .filter((item) => item.type === "text" && typeof item.text === "string")
      .map((item) => item.text ?? "")
      .join("\n");
    return scrubSecrets(raw, [this.normalToken, this.jsToken]);
  }

  extractImage(result: McpToolCallResult): { data: Buffer; mimeType: string } | null {
    const img = (result.content ?? []).find(
      (item) => item.type === "image" && typeof item.data === "string"
    );
    if (!img?.data) return null;
    return {
      data: Buffer.from(img.data, "base64"),
      mimeType: img.mimeType ?? "image/jpeg",
    };
  }

  async crawl(args: CrawlToolArgs): Promise<{ text: string; isError: boolean }> {
    const res = await this.callToolRaw("crawl", { ...args });
    return { text: this.extractText(res), isError: Boolean(res.isError) };
  }

  async crawlMarkdown(args: CrawlMarkdownArgs): Promise<{ text: string; isError: boolean }> {
    const res = await this.callToolRaw("crawl_markdown", { ...args });
    return { text: this.extractText(res), isError: Boolean(res.isError) };
  }

  async crawlScreenshot(args: CrawlScreenshotArgs): Promise<{
    image: { data: Buffer; mimeType: string } | null;
    text: string;
    isError: boolean;
  }> {
    const res = await this.callToolRaw("crawl_screenshot", { ...args });
    return {
      image: this.extractImage(res),
      text: this.extractText(res),
      isError: Boolean(res.isError),
    };
  }

  async storageGet(args: StorageGetArgs): Promise<string> {
    const res = await this.callToolRaw("storage_get", { ...args });
    const text = this.extractText(res);
    if (res.isError) {
      throw new Error(`storage_get failed: ${text}`);
    }
    return text;
  }

  async storageList(options: { limit?: number; scrollOrder?: "asc" | "desc"; useJsToken?: boolean } = {}): Promise<string> {
    const res = await this.callToolRaw("storage_list", {
      limit: options.limit ?? 10,
      scroll_order: options.scrollOrder ?? "desc",
      use_js_token: options.useJsToken ?? false,
    });
    return this.extractText(res);
  }

  async storageDelete(rid: string, useJsToken = false): Promise<string> {
    const res = await this.callToolRaw("storage_delete", { rid, use_js_token: useJsToken });
    return this.extractText(res);
  }

  async storageCount(useJsToken = false): Promise<string> {
    const res = await this.callToolRaw("storage_count", { use_js_token: useJsToken });
    return this.extractText(res);
  }
}
