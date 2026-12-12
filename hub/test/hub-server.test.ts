import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Store } from "../src/store.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createHubServer, toStoreMessages, IngestItem } from "../src/hub-server.js";
import { isTailscaleAddress } from "../src/cli.js";
import { tempDir } from "./helpers.js";

const TOKEN = "test-token-abc";
const IPAD_TOKEN = "test-token-ipad";
const MCP_TOKEN = "test-mcp-token-xyz";
const BLOCK = ["signal", "org.whispersystems"];

async function withServer(fn: (url: string, store: Store, devices: Map<string, string>) => Promise<void>) {
  const store = new Store(join(tempDir(), "s.sqlite"));
  const devices = new Map([
    ["liam-iphone", TOKEN],
    ["liam-ipad", IPAD_TOKEN],
  ]);
  const server = createHubServer({ store, ingestTokens: () => devices, mcpToken: MCP_TOKEN, blocklist: BLOCK });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`, store, devices);
  } finally {
    server.close();
    store.close();
  }
}

function post(url: string, body: unknown, token: string | null = TOKEN) {
  return fetch(`${url}/v1/ingest`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

test("health needs no token, ingest does", async () => {
  await withServer(async (url) => {
    assert.equal((await fetch(`${url}/v1/health`)).status, 200);
    assert.equal((await post(url, { network: "sms", body: "x" }, null)).status, 401);
    assert.equal((await post(url, { network: "sms", body: "x" }, "wrong")).status, 401);
  });
});

test("accepts single items and batches, deduplicates retries, blocks Signal", async () => {
  await withServer(async (url, store) => {
    const one = { network: "sms", sender: "+14155550123", body: "Running late", sent_at: "2026-12-12T08:00:00Z" };
    let r = await post(url, one);
    assert.deepEqual(await r.json(), { accepted: 1, duplicates: 0, blocked: 0 });
    r = await post(url, one); // a Shortcuts automation firing twice
    assert.deepEqual(await r.json(), { accepted: 0, duplicates: 1, blocked: 0 });

    r = await post(url, {
      items: [
        { network: "com.linkedin.LinkedIn", kind: "notification", sender_name: "Recruiter", body: "New message", device: "liam-iphone" },
        { network: "org.whispersystems.signal", kind: "notification", body: "secret" },
      ],
    });
    assert.deepEqual(await r.json(), { accepted: 1, duplicates: 0, blocked: 1 });

    const rows = store.newMessages(0, 10);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].sent_at, Date.parse("2026-12-12T08:00:00Z"));
    assert.equal(rows[1].network, "com.linkedin.linkedin");
    assert.equal(rows[1].kind, "notification");
    assert.equal(rows[1].device, "liam-iphone");
    assert.ok(!rows.some((m) => m.body === "secret"));
  });
});

test("rejects malformed payloads", async () => {
  await withServer(async (url) => {
    assert.equal((await post(url, "{not json")).status, 400);
    assert.equal((await post(url, { body: "no network" })).status, 400);
    assert.equal((await post(url, { network: "sms", body: "x".repeat(20_001) })).status, 400);
    assert.equal((await post(url, { network: "sms", body: "x".repeat(900_000) + "y".repeat(200_000) })).status, 413);
  });
});

test("parses numeric timestamps in seconds or milliseconds", () => {
  const items = [
    IngestItem.parse({ network: "sms", body: "a", sent_at: 1_765_526_400 }),
    IngestItem.parse({ network: "sms", body: "b", sent_at: 1_765_526_400_000 }),
  ];
  const { messages } = toStoreMessages(items, BLOCK);
  assert.equal(messages[0].sentAt, 1_765_526_400_000);
  assert.equal(messages[1].sentAt, 1_765_526_400_000);
});

async function mcpClient(url: string, token: string) {
  const client = new Client({ name: "test", version: "0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${url}/mcp`), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  return client;
}

test("serves MCP over HTTP with its own token", async () => {
  await withServer(async (url) => {
    await post(url, { network: "sms", sender_name: "Sam", body: "Call me after 5", device: "liam-iphone" });
    const client = await mcpClient(url, MCP_TOKEN);
    const { tools } = await client.listTools();
    assert.ok(tools.some((t) => t.name === "list_new_messages"));
    const res = (await client.callTool({ name: "list_new_messages", arguments: {} })) as { content: Array<{ text: string }> };
    const data = JSON.parse(res.content[1].text);
    assert.equal(data.messages[0].body, "Call me after 5");
    assert.equal(data.messages[0].via_device, "liam-iphone");
    await client.close();
  });
});

test("keeps the two tokens apart", async () => {
  await withServer(async (url) => {
    // The iPhone's ingest token cannot read through /mcp ...
    await assert.rejects(mcpClient(url, TOKEN));
    // ... and Claude's MCP token cannot post messages.
    assert.equal((await post(url, { network: "sms", body: "x" }, MCP_TOKEN)).status, 401);
    const get = await fetch(`${url}/mcp`, { headers: { authorization: `Bearer ${MCP_TOKEN}` } });
    assert.equal(get.status, 405);
  });
});

test("records the device that owns the token and honours revocation", async () => {
  await withServer(async (url, store, devices) => {
    // The body claims another device; the token decides.
    let r = await post(url, { network: "sms", body: "from the ipad", device: "liam-iphone" }, IPAD_TOKEN);
    assert.equal(r.status, 200);
    r = await post(url, { network: "sms", body: "from the phone" }, TOKEN);
    assert.equal(r.status, 200);
    const rows = store.newMessages(0, 10);
    assert.deepEqual(rows.map((m) => [m.body, m.device]), [["from the ipad", "liam-ipad"], ["from the phone", "liam-iphone"]]);
    devices.delete("liam-ipad"); // token revoke liam-ipad
    assert.equal((await post(url, { network: "sms", body: "after revoke" }, IPAD_TOKEN)).status, 401);
    assert.equal((await post(url, { network: "sms", body: "phone still works" }, TOKEN)).status, 200);
  });
});

test("recognises Tailscale addresses", () => {
  assert.ok(isTailscaleAddress("100.101.102.103"));
  assert.ok(isTailscaleAddress("fd7a:115c:a1e0::1"));
  assert.ok(!isTailscaleAddress("100.63.0.1"));
  assert.ok(!isTailscaleAddress("192.168.1.20"));
  assert.ok(!isTailscaleAddress("0.0.0.0"));
});
