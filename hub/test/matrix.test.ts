import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import { statSync } from "node:fs";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Store } from "../src/store.js";
import {
  MatrixClient,
  MatrixSource,
  bridgeInfo,
  messageBody,
  normaliseHomeserver,
  stripReplyFallback,
  type MatrixEvent,
  type SyncResponse,
} from "../src/matrix.js";
import { matrixSessionPath, matrixSettings, readMatrixSession, writeMatrixSession } from "../src/config.js";
import { tempDir } from "./helpers.js";

const ME = "@liam:example.test";
const BOT = "@discordbot:example.test";
const TOKEN = "syt_test_token";
const BLOCK = ["signal", "org.whispersystems"];
const NOW = Date.parse("2026-12-15T12:00:00Z");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** Bridge info as mautrix-discord writes it. */
function bridgeState(protocolId: string, displayname: string, channel = "general"): MatrixEvent[] {
  const content = {
    bridgebot: BOT,
    creator: BOT,
    protocol: { id: protocolId, displayname },
    channel: { id: "123", displayname: channel },
  };
  return [
    { type: "m.bridge", state_key: "fi.mau.discord://discord/123", content },
    { type: "uk.half-shot.bridge", state_key: "fi.mau.discord://discord/123", content },
  ];
}

function member(userId: string, displayname: string): MatrixEvent {
  return { type: "m.room.member", state_key: userId, sender: userId, content: { membership: "join", displayname } };
}

let seq = 0;
function text(sender: string, body: string, ts: number, extra: Record<string, unknown> = {}): MatrixEvent {
  return {
    type: "m.room.message",
    event_id: `$ev${++seq}`,
    sender,
    origin_server_ts: ts,
    content: { msgtype: "m.text", body, ...extra },
  };
}

interface Fake {
  url: string;
  requests: Array<{ method: string; path: string; query: URLSearchParams; auth?: string; body?: unknown }>;
  /** Sync responses keyed by the since token ("" for the first sync). */
  syncs: Map<string, SyncResponse | { status: number; body: unknown }>;
  messages: Map<string, { chunk: MatrixEvent[]; end?: string; state?: MatrixEvent[] }>;
  state: Map<string, MatrixEvent[]>;
  members: Map<string, Record<string, unknown>>;
  close: () => Promise<void>;
}

/** A homeserver that answers the few endpoints the hub uses, from canned responses. */
async function fakeHomeserver(): Promise<Fake> {
  const fake: Omit<Fake, "url" | "close"> = {
    requests: [],
    syncs: new Map(),
    messages: new Map(),
    state: new Map(),
    members: new Map(),
  };
  const readBody = (req: IncomingMessage) =>
    new Promise<unknown>((resolve) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", () => resolve(raw ? JSON.parse(raw) : undefined));
    });
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://fake");
    const path = decodeURIComponent(url.pathname);
    const body = await readBody(req);
    fake.requests.push({ method: req.method ?? "", path, query: url.searchParams, auth: req.headers.authorization, body });
    const reply = (status: number, json: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(json));
    };
    if (path === "/_matrix/client/v3/login") {
      const b = body as { password?: string; identifier?: { user?: string } };
      if (b.password !== "hunter2") return reply(403, { errcode: "M_FORBIDDEN", error: "Invalid password" });
      return reply(200, { access_token: TOKEN, user_id: ME, device_id: "HUBDEVICE" });
    }
    if (req.headers.authorization !== `Bearer ${TOKEN}`) {
      return reply(401, { errcode: "M_UNKNOWN_TOKEN", error: "Invalid access token" });
    }
    if (path === "/_matrix/client/v3/account/whoami") return reply(200, { user_id: ME, device_id: "HUBDEVICE" });
    if (path === "/_matrix/client/v3/sync") {
      const r = fake.syncs.get(url.searchParams.get("since") ?? "");
      if (!r) return reply(200, { next_batch: url.searchParams.get("since") ?? "s0" });
      if ("status" in r) return reply(r.status, r.body);
      return reply(200, r);
    }
    let m = path.match(/^\/_matrix\/client\/v3\/rooms\/([^/]+)\/messages$/);
    if (m) return reply(200, fake.messages.get(`${m[1]}|${url.searchParams.get("from")}`) ?? { chunk: [] });
    m = path.match(/^\/_matrix\/client\/v3\/rooms\/([^/]+)\/state\/m\.room\.member\/(.+)$/);
    if (m) {
      const found = fake.members.get(`${m[1]}|${m[2]}`);
      return found ? reply(200, found) : reply(404, { errcode: "M_NOT_FOUND", error: "not found" });
    }
    m = path.match(/^\/_matrix\/client\/v3\/rooms\/([^/]+)\/state$/);
    if (m) return reply(200, fake.state.get(m[1]) ?? []);
    reply(404, { errcode: "M_UNRECOGNIZED", error: "unknown endpoint" });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address() as AddressInfo;
  return {
    ...fake,
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((r) => server.close(() => r())),
  };
}

function source(fake: Fake, store: Store, extra: Partial<ConstructorParameters<typeof MatrixSource>[0]> = {}) {
  return new MatrixSource({
    store,
    client: new MatrixClient(fake.url, TOKEN),
    userId: ME,
    blocklist: BLOCK,
    backfillDays: 3,
    now: () => NOW,
    retryDelayMs: { min: 5, max: 10 },
    syncTimeoutMs: 10,
    ...extra,
  });
}

function rows(store: Store) {
  return store.db
    .prepare("SELECT source, network, chat_id, chat_name, sender, sender_name, is_from_me, body, sent_at FROM messages ORDER BY sent_at")
    .all()
    .map((r) => ({ ...r })) as Array<Record<string, unknown>>;
}

test("stores messages from bridged rooms only, and resumes from the saved sync token", async () => {
  const fake = await fakeHomeserver();
  const store = new Store(join(tempDir(), "s.sqlite"));
  try {
    fake.syncs.set("", {
      next_batch: "s1",
      rooms: {
        join: {
          "!discord:example.test": {
            state: {
              events: [
                ...bridgeState("discordgo", "Discord"),
                { type: "m.room.name", state_key: "", content: { name: "friends / general" } },
                member("@discord_42:example.test", "Kai"),
              ],
            },
            timeline: {
              events: [
                text(BOT, "Connected to Discord", NOW - HOUR),
                text("@discord_42:example.test", "ride tomorrow?", NOW - 50 * 60_000),
                text(ME, "yes, 9am", NOW - 40 * 60_000),
                text("@discord_42:example.test", "too old", NOW - 4 * DAY),
              ],
            },
          },
          "!plain:example.test": { state: { events: [] }, timeline: { events: [text("@x:example.test", "not bridged", NOW)] } },
          "!signal:example.test": {
            state: { events: bridgeState("signal", "Signal") },
            timeline: { events: [text("@signal_1:example.test", "secret", NOW)] },
          },
        },
        invite: { "!invite:example.test": {} },
      },
    });
    fake.syncs.set("s1", {
      next_batch: "s2",
      rooms: {
        join: {
          "!discord:example.test": {
            timeline: { events: [text("@discord_77:example.test", "new person", NOW - 10 * 60_000)] },
          },
        },
      },
    });
    fake.members.set("!discord:example.test|@discord_77:example.test", { membership: "join", displayname: "Will" });

    const logs: string[] = [];
    const first = await source(fake, store, { log: (l) => logs.push(l) }).syncOnce();
    assert.equal(first.stored, 2);
    assert.equal(first.skippedRooms, 2);
    assert.equal(store.getState("matrix.next_batch"), "s1");
    assert.ok(logs.some((l) => l.includes("!invite:example.test") && l.includes("accept the invite")));
    // The non-bridged room was checked once and remembered.
    assert.equal(fake.requests.filter((r) => r.path.endsWith("/state")).length, 1);

    // A restarted hub picks up from s1 and fetches an unknown sender's name once.
    const second = await source(fake, store).syncOnce();
    assert.equal(second.stored, 1);
    const syncs = fake.requests.filter((r) => r.path === "/_matrix/client/v3/sync");
    assert.equal(syncs[0].query.get("since"), null);
    assert.equal(syncs[0].query.get("timeout"), "0");
    assert.equal(syncs[1].query.get("since"), "s1");
    assert.ok(syncs.every((r) => r.auth === `Bearer ${TOKEN}`));

    assert.deepEqual(rows(store), [
      {
        source: "matrix",
        network: "discord",
        chat_id: "!discord:example.test",
        chat_name: "friends / general",
        sender: "@discord_42:example.test",
        sender_name: "Kai",
        is_from_me: 0,
        body: "ride tomorrow?",
        sent_at: NOW - 50 * 60_000,
      },
      {
        source: "matrix",
        network: "discord",
        chat_id: "!discord:example.test",
        chat_name: "friends / general",
        sender: ME,
        sender_name: null,
        is_from_me: 1,
        body: "yes, 9am",
        sent_at: NOW - 40 * 60_000,
      },
      {
        source: "matrix",
        network: "discord",
        chat_id: "!discord:example.test",
        chat_name: "friends / general",
        sender: "@discord_77:example.test",
        sender_name: "Will",
        is_from_me: 0,
        body: "new person",
        sent_at: NOW - 10 * 60_000,
      },
    ]);
    // Read tools see them like any other source.
    assert.deepEqual(store.newMessages(0, 10).map((m) => m.body), ["ride tomorrow?", "new person"]);
  } finally {
    store.close();
    await fake.close();
  }
});

test("backfills a limited timeline back to the window and no further", async () => {
  const fake = await fakeHomeserver();
  const store = new Store(join(tempDir(), "s.sqlite"));
  try {
    const room = "!dm:example.test";
    const kai = "@discord_42:example.test";
    fake.syncs.set("", {
      next_batch: "s1",
      rooms: {
        join: {
          [room]: {
            state: { events: [...bridgeState("discordgo", "Discord", "Kai"), member(kai, "Kai")] },
            timeline: { events: [text(kai, "latest", NOW - HOUR)], limited: true, prev_batch: "p1" },
          },
        },
      },
    });
    // /messages pages, newest first, as the homeserver returns them with dir=b.
    fake.messages.set(`${room}|p1`, { chunk: [text(kai, "one day ago", NOW - DAY), text(kai, "two days ago", NOW - 2 * DAY)], end: "p2" });
    fake.messages.set(`${room}|p2`, { chunk: [text(kai, "four days ago", NOW - 4 * DAY)], end: "p3" });
    fake.messages.set(`${room}|p3`, { chunk: [text(kai, "never fetched", NOW - 9 * DAY)], end: "p4" });

    const stats = await source(fake, store).syncOnce();
    assert.equal(stats.stored, 3);
    assert.deepEqual(rows(store).map((r) => r.body), ["two days ago", "one day ago", "latest"]);
    const pages = fake.requests.filter((r) => r.path.endsWith("/messages"));
    assert.deepEqual(pages.map((r) => r.query.get("from")), ["p1", "p2"]);
    assert.ok(pages.every((r) => r.query.get("dir") === "b"));
    assert.equal(store.getState("matrix.next_batch"), "s1");
  } finally {
    store.close();
    await fake.close();
  }
});

test("learns about a room joined later by reading its state", async () => {
  const fake = await fakeHomeserver();
  const store = new Store(join(tempDir(), "s.sqlite"));
  try {
    store.setState("matrix.next_batch", "s5");
    fake.syncs.set("s5", {
      next_batch: "s6",
      rooms: { join: { "!new:example.test": { timeline: { events: [text("@discord_9:example.test", "hello", NOW - 60_000)] } } } },
    });
    fake.state.set("!new:example.test", [
      ...bridgeState("discordgo", "Discord", "Liya"),
      member("@discord_9:example.test", "Liya"),
    ]);
    assert.equal((await source(fake, store).syncOnce()).stored, 1);
    const [row] = rows(store);
    assert.equal(row.network, "discord");
    assert.equal(row.chat_name, "Liya");
    assert.equal(row.sender_name, "Liya");
  } finally {
    store.close();
    await fake.close();
  }
});

test("keeps only the configured networks and never reads encrypted rooms", async () => {
  const fake = await fakeHomeserver();
  const store = new Store(join(tempDir(), "s.sqlite"));
  try {
    fake.syncs.set("", {
      next_batch: "s1",
      rooms: {
        join: {
          "!wa:example.test": {
            state: { events: bridgeState("whatsapp", "WhatsApp") },
            timeline: { events: [text("@whatsapp_1:example.test", "from whatsapp", NOW - 60_000)] },
          },
          "!enc:example.test": {
            state: { events: bridgeState("discordgo", "Discord") },
            timeline: {
              events: [
                {
                  type: "m.room.encrypted",
                  event_id: "$enc",
                  sender: "@discord_1:example.test",
                  origin_server_ts: NOW - 60_000,
                  content: { algorithm: "m.megolm.v1.aes-sha2", ciphertext: "..." },
                },
              ],
            },
          },
        },
      },
    });
    const logs: string[] = [];
    const stats = await source(fake, store, { networks: ["discord"], log: (l) => logs.push(l) }).syncOnce();
    assert.equal(stats.stored, 0);
    assert.equal(stats.encrypted, 1);
    assert.equal(rows(store).length, 0);
    assert.ok(logs.some((l) => l.includes("encrypted")));
  } finally {
    store.close();
    await fake.close();
  }
});

test("the loop retries errors and stops when the token is rejected", async () => {
  const fake = await fakeHomeserver();
  const store = new Store(join(tempDir(), "s.sqlite"));
  try {
    fake.syncs.set("", { status: 502, body: { error: "bad gateway" } });
    const logs: string[] = [];
    const s = source(fake, store, { log: (l) => logs.push(l) });
    const running = s.start();
    while (!logs.some((l) => l.includes("retrying"))) await new Promise((r) => setTimeout(r, 5));
    fake.syncs.set("", { status: 401, body: { errcode: "M_UNKNOWN_TOKEN", error: "Token expired" } });
    await running;
    assert.ok(logs.some((l) => l.includes("matrix login")));
    assert.equal(store.getState("matrix.next_batch"), null);
  } finally {
    store.close();
    await fake.close();
  }
});

test("stop() ends a running loop", async () => {
  const fake = await fakeHomeserver();
  const store = new Store(join(tempDir(), "s.sqlite"));
  try {
    const s = source(fake, store);
    void s.start();
    while (!store.getState("matrix.next_batch")) await new Promise((r) => setTimeout(r, 5));
    await s.stop();
  } finally {
    store.close();
    await fake.close();
  }
});

test("login saves the session with mode 600 and never the password", async () => {
  const fake = await fakeHomeserver();
  const home = tempDir();
  process.env.MESSAGINGMCP_HOME = home;
  try {
    const client = new MatrixClient(fake.url, null);
    await assert.rejects(client.login("liam", "wrong"), /M_FORBIDDEN/);
    const session = await client.login("liam", "hunter2");
    assert.deepEqual(session, { homeserver: fake.url, user_id: ME, device_id: "HUBDEVICE", access_token: TOKEN });
    const login = fake.requests.find((r) => r.path.endsWith("/login") && (r.body as { password: string }).password === "hunter2");
    assert.equal((login?.body as { initial_device_display_name: string }).initial_device_display_name, "messagingmcp-hub");

    writeMatrixSession(session);
    assert.equal(statSync(matrixSessionPath()).mode & 0o777, 0o600);
    assert.deepEqual(readMatrixSession(), session);
    assert.equal((await new MatrixClient(session.homeserver, session.access_token).whoami()).user_id, ME);
  } finally {
    delete process.env.MESSAGINGMCP_HOME;
    await fake.close();
  }
});

test("reads settings from the environment", () => {
  assert.deepEqual(matrixSettings({}), { networks: [], backfillDays: 3 });
  assert.deepEqual(matrixSettings({ MESSAGINGMCP_MATRIX_NETWORKS: " Discord, whatsapp ", MESSAGINGMCP_MATRIX_BACKFILL_DAYS: "0" }), {
    networks: ["discord", "whatsapp"],
    backfillDays: 0,
  });
  assert.throws(() => matrixSettings({ MESSAGINGMCP_MATRIX_BACKFILL_DAYS: "lots" }));
});

test("accepts only safe homeserver URLs", () => {
  assert.equal(normaliseHomeserver("https://matrix.example.org/"), "https://matrix.example.org");
  assert.equal(normaliseHomeserver("http://127.0.0.1:8008"), "http://127.0.0.1:8008");
  assert.equal(normaliseHomeserver("http://100.101.102.103:8008"), "http://100.101.102.103:8008");
  assert.throws(() => normaliseHomeserver("http://matrix.example.org"), /https/);
  assert.throws(() => normaliseHomeserver("https://user:pass@matrix.example.org"));
  assert.throws(() => normaliseHomeserver("not a url"));
});

test("maps bridge info and message content", () => {
  assert.equal(bridgeInfo(bridgeState("discordgo", "Discord"))?.network, "discord");
  assert.equal(bridgeInfo(bridgeState("facebook", "Facebook"))?.network, "messenger");
  assert.equal(bridgeInfo(bridgeState("telegram", "Telegram"))?.network, "telegram");
  assert.equal(bridgeInfo([{ type: "m.room.name", state_key: "", content: { name: "x" } }]), null);

  assert.equal(messageBody({ msgtype: "m.text", body: "hi" }), "hi");
  assert.equal(messageBody({ msgtype: "m.emote", body: "waves" }), "* waves");
  assert.equal(messageBody({ msgtype: "m.image", body: "board.jpg" }), "[image] board.jpg");
  assert.equal(
    messageBody({ msgtype: "m.text", body: "fixed", "m.new_content": { body: "fixed" }, "m.relates_to": { rel_type: "m.replace", event_id: "$a" } }),
    null,
  );
  assert.equal(
    messageBody({
      msgtype: "m.text",
      body: "> <@discord_42:example.test> ride tomorrow?\n\nyes, 9am",
      "m.relates_to": { "m.in_reply_to": { event_id: "$a" } },
    }),
    "yes, 9am",
  );
  assert.equal(stripReplyFallback("> not a reply, just a quote"), "");
  assert.equal(messageBody({ msgtype: "m.text", body: "x".repeat(25_000) })?.length, 20_000);
});
