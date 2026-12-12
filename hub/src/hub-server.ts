import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { timingSafeEqual, createHash } from "node:crypto";
import { z } from "zod";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { Store, contentId, type NewMessage } from "./store.js";
import { createMcpServer } from "./mcp-server.js";

const MAX_REQUEST_BYTES = 1_000_000;
const MAX_ITEMS = 200;
const MAX_BODY_CHARS = 20_000;

/** What a device (the IosMessagingHub iPhone app, a Shortcuts automation) sends. */
export const IngestItem = z.object({
  /** Network or app identifier, e.g. "sms", "imessage", "whatsapp", "com.linkedin.LinkedIn". */
  network: z.string().trim().min(1).max(128),
  kind: z.enum(["message", "notification"]).default("message"),
  /** Optional id from the device; without one the hub derives an id from the content. */
  external_id: z.string().trim().min(1).max(256).optional(),
  chat_id: z.string().trim().min(1).max(512).optional(),
  chat_name: z.string().max(512).optional(),
  sender: z.string().max(512).optional(),
  sender_name: z.string().max(512).optional(),
  body: z.string().max(MAX_BODY_CHARS).optional(),
  /** ISO 8601 string or Unix milliseconds. Defaults to the time the hub receives it. */
  sent_at: z.union([z.string(), z.number()]).optional(),
  /** Accepted for compatibility but ignored: the hub records the device that owns the token. */
  device: z.string().trim().max(128).optional(),
});
export type IngestItem = z.infer<typeof IngestItem>;

const IngestBody = z.union([
  z.object({ items: z.array(IngestItem).min(1).max(MAX_ITEMS) }),
  IngestItem.transform((item) => ({ items: [item] })),
]);

function parseSentAt(value: string | number | undefined, fallback: number): number {
  if (value === undefined || value === "") return fallback;
  if (typeof value === "number") return value < 1e11 ? value * 1000 : value;
  const asNumber = Number(value);
  if (Number.isFinite(asNumber)) return asNumber < 1e11 ? asNumber * 1000 : asNumber;
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export function isBlocked(item: Pick<IngestItem, "network">, blocklist: string[]): boolean {
  const network = item.network.toLowerCase();
  return blocklist.some((b) => network.includes(b));
}

/** Convert validated companion items into store rows, dropping anything on the blocklist. */
export function toStoreMessages(
  items: IngestItem[],
  blocklist: string[],
  device: string | null = null,
  now = Date.now(),
): { messages: NewMessage[]; blocked: number } {
  const messages: NewMessage[] = [];
  let blocked = 0;
  for (const item of items) {
    if (isBlocked(item, blocklist)) {
      blocked++;
      continue;
    }
    const sentAt = parseSentAt(item.sent_at, now);
    const chatId = item.chat_id ?? item.sender ?? item.sender_name ?? item.network;
    const externalId =
      item.external_id ??
      // Without a device id, identical content from the same sender within the same minute is one item,
      // so a Shortcuts automation that fires twice does not create duplicates.
      contentId([item.network, item.kind, chatId, item.sender, item.body, Math.floor(sentAt / 60_000)]);
    messages.push({
      source: "companion",
      network: item.network.toLowerCase(),
      externalId: `${item.network.toLowerCase()}:${externalId}`,
      chatId,
      chatName: item.chat_name ?? null,
      sender: item.sender ?? null,
      senderName: item.sender_name ?? null,
      isFromMe: false,
      body: item.body ?? null,
      kind: item.kind,
      sentAt,
      device,
    });
  }
  return { messages, blocked };
}

function tokenMatches(header: string | undefined, token: string): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  // Compare fixed-length digests so the comparison takes the same time whatever the input length.
  const a = createHash("sha256").update(header.slice(7)).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b);
}

/** The device whose ingest token the request carries, or null. Checks every token, so timing does not reveal which matched. */
function ingestDevice(header: string | undefined, tokens: Map<string, string>): string | null {
  let device: string | null = null;
  for (const [name, token] of tokens) {
    if (tokenMatches(header, token) && device === null) device = name;
  }
  return device;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(json);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_REQUEST_BYTES) {
        reject(Object.assign(new Error("request too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

async function readJson(req: IncomingMessage, res: ServerResponse): Promise<{ ok: true; json: unknown } | { ok: false }> {
  if (Number(req.headers["content-length"] ?? 0) > MAX_REQUEST_BYTES) {
    res.setHeader("connection", "close");
    send(res, 413, { error: "request too large" });
    return { ok: false };
  }
  const raw = await readBody(req);
  try {
    return { ok: true, json: JSON.parse(raw) };
  } catch {
    send(res, 400, { error: "body is not valid JSON" });
    return { ok: false };
  }
}

export interface HubServerOptions {
  store: Store;
  /**
   * Per-device tokens for posting, device name to token, called on every ingest request so that
   * new and revoked devices apply without a restart. Grants write access to /v1/ingest only.
   */
  ingestTokens: () => Map<string, string>;
  /** Token Claude uses for MCP over HTTP. Grants read access to /mcp only. Omit to disable /mcp. */
  mcpToken?: string;
  blocklist: string[];
  log?: (line: string) => void;
}

async function handleIngest(
  req: IncomingMessage,
  res: ServerResponse,
  opts: HubServerOptions,
  device: string,
): Promise<void> {
  const { store, blocklist, log = () => {} } = opts;
  const body = await readJson(req, res);
  if (!body.ok) return;
  const parsed = IngestBody.safeParse(body.json);
  if (!parsed.success) {
    return send(res, 400, { error: "invalid payload", issues: parsed.error.issues.slice(0, 10) });
  }
  const { messages, blocked } = toStoreMessages(parsed.data.items, blocklist, device);
  const accepted = messages.length ? store.insertMany(messages) : 0;
  const duplicates = messages.length - accepted;
  log(`ingest: ${device}: ${accepted} new, ${duplicates} duplicate, ${blocked} blocked`);
  send(res, 200, { accepted, duplicates, blocked });
}

/**
 * MCP over Streamable HTTP, stateless: each POST gets a fresh server and transport, so the
 * process keeps no per-client state and restarts are invisible to clients.
 */
async function handleMcp(req: IncomingMessage, res: ServerResponse, opts: HubServerOptions): Promise<void> {
  if (req.method !== "POST") {
    // Stateless mode offers no server-initiated stream (GET) and no sessions to delete (DELETE).
    res.setHeader("allow", "POST");
    return send(res, 405, { error: "method not allowed" });
  }
  const body = await readJson(req, res);
  if (!body.ok) return;
  const server = createMcpServer({ store: opts.store });
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, body.json);
}

/**
 * The hub's HTTP listener. It binds loopback and is published to the tailnet over HTTPS by
 * `tailscale serve`, so it is reachable only over Tailscale.
 *   GET  /v1/health  -> {"ok":true}                                   no auth
 *   POST /v1/ingest  -> {"accepted":n,"duplicates":n,"blocked":n}     a device's ingest token
 *   POST /mcp        -> MCP Streamable HTTP (JSON responses)          MCP token
 */
export function createHubServer(opts: HubServerOptions): Server {
  const log = opts.log ?? (() => {});
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://hub");
      if (req.method === "GET" && url.pathname === "/v1/health") {
        return send(res, 200, { ok: true });
      }
      if (url.pathname === "/v1/ingest") {
        if (req.method !== "POST") return send(res, 405, { error: "method not allowed" });
        const device = ingestDevice(req.headers.authorization, opts.ingestTokens());
        if (!device) {
          log(`ingest: rejected request without a valid token from ${req.socket.remoteAddress}`);
          return send(res, 401, { error: "unauthorized" });
        }
        return await handleIngest(req, res, opts, device);
      }
      if (url.pathname === "/mcp" && opts.mcpToken) {
        if (!tokenMatches(req.headers.authorization, opts.mcpToken)) {
          log(`mcp: rejected request without a valid token from ${req.socket.remoteAddress}`);
          return send(res, 401, { error: "unauthorized" });
        }
        return await handleMcp(req, res, opts);
      }
      return send(res, 404, { error: "not found" });
    } catch (err) {
      const status = (err as { status?: number }).status ?? 500;
      log(`http: error ${(err as Error).message}`);
      if (!res.headersSent) send(res, status, { error: status === 413 ? "request too large" : "internal error" });
    }
  });
}
