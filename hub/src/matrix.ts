import type { NewMessage, Store } from "./store.js";

/**
 * The Matrix source. The hub logs in to a Matrix homeserver as the user, like any other client, and
 * copies messages from rooms that a mautrix bridge created (Discord first) into the store.
 *
 * It only reads. It never sends, joins, leaves or changes anything in Matrix, so the bridges never
 * receive anything from the hub. Logging in and out (the `matrix login` and `matrix logout` commands)
 * are the only requests that change the user's account, and they only touch the hub's own device.
 */

/** Bodies longer than this are cut, matching the ingest endpoint's limit. */
const MAX_BODY_CHARS = 20_000;
/** Events per room asked for in a sync, and per page when backfilling. */
const TIMELINE_LIMIT = 50;
/** Pages of history fetched per room when filling a gap, so a large room cannot stall the loop. */
const MAX_BACKFILL_PAGES = 10;
/** How long the homeserver may hold a sync open when nothing happens. */
const SYNC_TIMEOUT_MS = 30_000;

const NEXT_BATCH_KEY = "matrix.next_batch";
const ROOM_KEY_PREFIX = "matrix.room:";

export const DEVICE_DISPLAY_NAME = "messagingmcp-hub";

/** What the hub keeps after `matrix login`. Stored mode 600 in the data directory. */
export interface MatrixSession {
  homeserver: string;
  user_id: string;
  device_id?: string;
  access_token: string;
}

export interface MatrixEvent {
  type: string;
  event_id?: string;
  sender?: string;
  origin_server_ts?: number;
  state_key?: string;
  content?: Record<string, unknown>;
}

interface Timeline {
  events?: MatrixEvent[];
  limited?: boolean;
  prev_batch?: string;
}

interface JoinedRoom {
  state?: { events?: MatrixEvent[] };
  timeline?: Timeline;
}

export interface SyncResponse {
  next_batch: string;
  rooms?: {
    join?: Record<string, JoinedRoom>;
    invite?: Record<string, unknown>;
  };
}

interface MessagesResponse {
  chunk?: MatrixEvent[];
  state?: MatrixEvent[];
  end?: string;
}

export class MatrixError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errcode?: string,
  ) {
    super(message);
  }
}

/** An expired or revoked access token. The loop stops: retrying cannot fix it. */
export function isAuthError(err: unknown): boolean {
  return err instanceof MatrixError && (err.status === 401 || err.errcode === "M_UNKNOWN_TOKEN");
}

function isLoopbackHost(host: string): boolean {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host.endsWith(".localhost");
}

function isTailscaleHost(host: string): boolean {
  const bare = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (bare.startsWith("fd7a:115c:a1e0:")) return true;
  const m = bare.match(/^100\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  return Boolean(m && Number(m[1]) >= 64 && Number(m[1]) <= 127);
}

/**
 * Check and tidy a homeserver URL. HTTPS is required, except on loopback or a Tailscale address,
 * where traffic is already local or inside WireGuard. The access token travels with every request.
 */
export function normaliseHomeserver(input: string): string {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new Error(`"${input}" is not a URL. Give the homeserver's address, e.g. https://matrix.example.org`);
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error(`homeserver URL must start with https:// (got ${url.protocol})`);
  }
  if (url.protocol === "http:" && !isLoopbackHost(url.hostname) && !isTailscaleHost(url.hostname)) {
    throw new Error(
      "homeserver URL must use https:// unless it is on loopback or a Tailscale address, " +
        "because the access token is sent with every request",
    );
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error("homeserver URL must not contain credentials, a query or a fragment");
  }
  return url.origin + url.pathname.replace(/\/+$/, "");
}

/** A thin client for the few Client-Server API endpoints the hub uses. */
export class MatrixClient {
  readonly homeserver: string;

  constructor(
    homeserver: string,
    private readonly accessToken: string | null,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.homeserver = normaliseHomeserver(homeserver);
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    opts: { query?: Record<string, string | number | undefined>; body?: unknown; signal?: AbortSignal } = {},
  ): Promise<T> {
    const url = new URL(this.homeserver + path);
    for (const [k, v] of Object.entries(opts.query ?? {})) {
      if (v !== undefined) url.searchParams.set(k, String(v));
    }
    const headers: Record<string, string> = { accept: "application/json" };
    if (this.accessToken) headers.authorization = `Bearer ${this.accessToken}`;
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    const res = await this.fetchImpl(url, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: opts.signal,
      redirect: "error",
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    } catch {
      // Leave json empty; the status decides.
    }
    if (!res.ok) {
      const errcode = typeof json.errcode === "string" ? json.errcode : undefined;
      const error = typeof json.error === "string" ? json.error : res.statusText;
      throw new MatrixError(`${method} ${path}: ${res.status} ${errcode ?? ""} ${error}`.trim(), res.status, errcode);
    }
    return json as T;
  }

  /** Password login for the hub's own device. Returns what the session file stores. */
  async login(user: string, password: string): Promise<MatrixSession> {
    const r = await this.request<{ access_token?: string; user_id?: string; device_id?: string }>(
      "POST",
      "/_matrix/client/v3/login",
      {
        body: {
          type: "m.login.password",
          identifier: { type: "m.id.user", user },
          password,
          initial_device_display_name: DEVICE_DISPLAY_NAME,
        },
      },
    );
    if (!r.access_token || !r.user_id) throw new Error("login: the homeserver returned no access token");
    return { homeserver: this.homeserver, user_id: r.user_id, device_id: r.device_id, access_token: r.access_token };
  }

  /** Ends the hub's device session on the homeserver. */
  async logout(): Promise<void> {
    await this.request("POST", "/_matrix/client/v3/logout", { body: {} });
  }

  whoami(): Promise<{ user_id: string; device_id?: string }> {
    return this.request("GET", "/_matrix/client/v3/account/whoami");
  }

  sync(since: string | null, filter: unknown, timeoutMs: number, signal?: AbortSignal): Promise<SyncResponse> {
    return this.request("GET", "/_matrix/client/v3/sync", {
      query: { filter: JSON.stringify(filter), since: since ?? undefined, timeout: since ? timeoutMs : 0 },
      signal,
    });
  }

  messagesBefore(roomId: string, from: string, filter: unknown, signal?: AbortSignal): Promise<MessagesResponse> {
    return this.request("GET", `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/messages`, {
      query: { dir: "b", from, limit: TIMELINE_LIMIT, filter: JSON.stringify(filter) },
      signal,
    });
  }

  roomState(roomId: string, signal?: AbortSignal): Promise<MatrixEvent[]> {
    return this.request("GET", `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/state`, { signal });
  }

  memberState(roomId: string, userId: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
    return this.request(
      "GET",
      `/_matrix/client/v3/rooms/${encodeURIComponent(roomId)}/state/m.room.member/${encodeURIComponent(userId)}`,
      { signal },
    );
  }
}

/** Bridge info state events. mautrix bridges send both the MSC2346 name and the older one. */
const BRIDGE_EVENT_TYPES = ["m.bridge", "uk.half-shot.bridge"];

/**
 * A bridge's protocol id, as it appears in the room's bridge info, mapped to the network name the hub
 * stores. mautrix-discord says "discordgo". Unknown ids are stored as they are, lower-cased.
 */
const PROTOCOL_NETWORKS: Record<string, string> = {
  discordgo: "discord",
  discord: "discord",
  whatsapp: "whatsapp",
  instagram: "instagram",
  facebook: "messenger",
  messenger: "messenger",
  meta: "messenger",
  linkedin: "linkedin",
  slackgo: "slack",
  slack: "slack",
  telegram: "telegram",
  gmessages: "googlemessages",
  googlechat: "googlechat",
  signal: "signal",
};

export interface BridgeInfo {
  network: string;
  /** The bridge's own id and name, kept so the blocklist can match them too. */
  protocolId: string;
  protocolName: string | null;
  bridgebot: string | null;
  channelName: string | null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function obj(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

/** The room's bridge, from its state events, or null when no bridge manages it. */
export function bridgeInfo(stateEvents: MatrixEvent[]): BridgeInfo | null {
  for (const type of BRIDGE_EVENT_TYPES) {
    for (const ev of stateEvents) {
      if (ev.type !== type || ev.state_key === undefined) continue;
      const content = obj(ev.content);
      const protocol = obj(content.protocol);
      const protocolId = str(protocol.id)?.toLowerCase();
      if (!protocolId) continue;
      return {
        network: PROTOCOL_NETWORKS[protocolId] ?? protocolId,
        protocolId,
        protocolName: str(protocol.displayname),
        bridgebot: str(content.bridgebot),
        channelName: str(obj(content.channel).displayname),
      };
    }
  }
  return null;
}

/**
 * A reply's body starts with the quoted message ("> <@user> text") and a blank line. Drop that copy
 * so the stored body is what the sender wrote.
 */
export function stripReplyFallback(body: string): string {
  if (!body.startsWith("> ")) return body;
  const lines = body.split("\n");
  let i = 0;
  while (i < lines.length && lines[i].startsWith(">")) i++;
  if (i < lines.length && lines[i] === "") i++;
  return lines.slice(i).join("\n");
}

const MEDIA_LABELS: Record<string, string> = {
  "m.image": "image",
  "m.video": "video",
  "m.audio": "audio",
  "m.file": "file",
  "m.sticker": "sticker",
};

/** The text to store for an m.room.message, or null for events the hub skips (edits, unknown types). */
export function messageBody(content: Record<string, unknown>): string | null {
  const relates = obj(content["m.relates_to"]);
  // An edit repeats the message with new text. The original is already stored, so skip it.
  if (relates.rel_type === "m.replace") return null;
  const msgtype = str(content.msgtype);
  const body = str(content.body);
  if (!msgtype) return null;
  let text: string | null;
  if (msgtype === "m.text" || msgtype === "m.notice") {
    text = body;
  } else if (msgtype === "m.emote") {
    text = body ? `* ${body}` : null;
  } else if (MEDIA_LABELS[msgtype]) {
    text = body ? `[${MEDIA_LABELS[msgtype]}] ${body}` : `[${MEDIA_LABELS[msgtype]}]`;
  } else if (msgtype === "m.location") {
    text = body ? `[location] ${body}` : "[location]";
  } else {
    text = body;
  }
  if (text === null) return null;
  if (obj(relates["m.in_reply_to"]).event_id) text = stripReplyFallback(text);
  return text.length > MAX_BODY_CHARS ? text.slice(0, MAX_BODY_CHARS) : text;
}

/** What the hub remembers about a room between restarts. `network` null means: not bridged, ignore it. */
interface RoomInfo {
  network: string | null;
  protocolId?: string;
  protocolName?: string | null;
  bridgebot?: string | null;
  name?: string | null;
}

export interface MatrixSourceOptions {
  store: Store;
  client: MatrixClient;
  /** The user the hub is logged in as. Their messages are stored as `is_from_me`. */
  userId: string;
  /** Networks, app ids or bridge ids never stored (Signal by default). Substring match, lower case. */
  blocklist: string[];
  /** If set, only these networks are stored, e.g. ["discord"]. */
  networks?: string[];
  /** How far back to copy history the first time a room is seen. */
  backfillDays: number;
  log?: (line: string) => void;
  now?: () => number;
  /** Wait between retries after an error, in ms. Grows to the maximum. */
  retryDelayMs?: { min: number; max: number };
  syncTimeoutMs?: number;
}

/** The sync filter: only what the hub needs, so syncs stay small. */
export function syncFilter() {
  return {
    presence: { not_types: ["*"] },
    account_data: { not_types: ["*"] },
    room: {
      include_leave: false,
      account_data: { not_types: ["*"] },
      ephemeral: { not_types: ["*"] },
      state: { types: [...BRIDGE_EVENT_TYPES, "m.room.name", "m.room.member"], lazy_load_members: true },
      timeline: {
        types: ["m.room.message", "m.room.encrypted", "m.room.name", "m.room.member", ...BRIDGE_EVENT_TYPES],
        limit: TIMELINE_LIMIT,
        lazy_load_members: true,
      },
    },
  };
}

const HISTORY_FILTER = {
  types: ["m.room.message", "m.room.encrypted", "m.room.member", "m.room.name"],
  lazy_load_members: true,
};

export interface SyncStats {
  stored: number;
  duplicates: number;
  skippedRooms: number;
  encrypted: number;
}

/**
 * Keeps the store in step with the user's bridged rooms: a /sync loop whose position is saved in the
 * store, so a restart resumes where it stopped and nothing is stored twice.
 */
export class MatrixSource {
  private readonly opts: MatrixSourceOptions;
  private readonly log: (line: string) => void;
  private readonly now: () => number;
  /** Display names per room, user id to name. Filled from member events, fetched once on a miss. */
  private readonly members = new Map<string, Map<string, string | null>>();
  private readonly invitesLogged = new Set<string>();
  private readonly encryptedLogged = new Set<string>();
  private abort: AbortController | null = null;
  private running: Promise<void> | null = null;

  constructor(opts: MatrixSourceOptions) {
    this.opts = opts;
    this.log = opts.log ?? (() => {});
    this.now = opts.now ?? Date.now;
  }

  /** Runs the loop until stop() or an authentication error. */
  start(): Promise<void> {
    if (this.running) return this.running;
    this.abort = new AbortController();
    const signal = this.abort.signal;
    const { min, max } = this.opts.retryDelayMs ?? { min: 1_000, max: 60_000 };
    this.running = (async () => {
      let delay = min;
      while (!signal.aborted) {
        try {
          await this.syncOnce(signal);
          delay = min;
        } catch (err) {
          if (signal.aborted) break;
          if (isAuthError(err)) {
            this.log(
              "matrix: the homeserver no longer accepts the hub's access token; stopped. " +
                "Log in again with: messagingmcp matrix login",
            );
            break;
          }
          this.log(`matrix: sync failed (${describe(err)}); retrying in ${Math.round(delay / 1000)}s`);
          await sleep(delay, signal);
          delay = Math.min(delay * 2, max);
        }
      }
    })();
    return this.running;
  }

  async stop(): Promise<void> {
    this.abort?.abort();
    await this.running;
    this.running = null;
  }

  /** One /sync round trip: store what arrived, then save the position. */
  async syncOnce(signal?: AbortSignal): Promise<SyncStats> {
    const { store, client } = this.opts;
    const since = store.getState(NEXT_BATCH_KEY);
    const res = await client.sync(since, syncFilter(), this.opts.syncTimeoutMs ?? SYNC_TIMEOUT_MS, signal);
    const stats: SyncStats = { stored: 0, duplicates: 0, skippedRooms: 0, encrypted: 0 };

    for (const roomId of Object.keys(res.rooms?.invite ?? {})) {
      if (this.invitesLogged.has(roomId)) continue;
      this.invitesLogged.add(roomId);
      this.log(`matrix: invited to ${roomId}. The hub never joins rooms; accept the invite in Element to include it.`);
    }

    for (const [roomId, room] of Object.entries(res.rooms?.join ?? {})) {
      const r = await this.processRoom(roomId, room, signal);
      stats.stored += r.stored;
      stats.duplicates += r.duplicates;
      stats.encrypted += r.encrypted;
      if (r.skipped) stats.skippedRooms++;
    }

    if (!res.next_batch) throw new Error("sync response has no next_batch");
    store.setState(NEXT_BATCH_KEY, res.next_batch);
    if (stats.stored) this.log(`matrix: ${stats.stored} new message${stats.stored === 1 ? "" : "s"}`);
    return stats;
  }

  private roomInfo(roomId: string): RoomInfo | undefined {
    const raw = this.opts.store.getState(ROOM_KEY_PREFIX + roomId);
    if (!raw) return undefined;
    try {
      return JSON.parse(raw) as RoomInfo;
    } catch {
      return undefined;
    }
  }

  private saveRoomInfo(roomId: string, info: RoomInfo): void {
    this.opts.store.setState(ROOM_KEY_PREFIX + roomId, JSON.stringify(info));
  }

  /** Is this network one the hub may store? */
  private allowed(info: RoomInfo): boolean {
    if (!info.network) return false;
    const names = [info.network, info.protocolId ?? "", info.protocolName ?? ""].map((s) => s.toLowerCase());
    if (this.opts.blocklist.some((b) => names.some((n) => n && n.includes(b)))) return false;
    const only = this.opts.networks;
    return !only?.length || only.includes(info.network);
  }

  private applyInfo(info: RoomInfo, events: MatrixEvent[]): RoomInfo {
    const bridge = bridgeInfo(events);
    let next = info;
    if (bridge) {
      next = {
        ...next,
        network: bridge.network,
        protocolId: bridge.protocolId,
        protocolName: bridge.protocolName,
        bridgebot: bridge.bridgebot,
        name: next.name ?? bridge.channelName,
      };
    }
    for (const ev of events) {
      if (ev.type === "m.room.name" && ev.state_key === "") {
        next = { ...next, name: str(obj(ev.content).name) ?? next.name ?? null };
      }
    }
    return next;
  }

  private rememberMembers(roomId: string, events: MatrixEvent[]): void {
    for (const ev of events) {
      if (ev.type !== "m.room.member" || !ev.state_key) continue;
      let names = this.members.get(roomId);
      if (!names) this.members.set(roomId, (names = new Map()));
      names.set(ev.state_key, str(obj(ev.content).displayname));
    }
  }

  private async displayName(roomId: string, userId: string, signal?: AbortSignal): Promise<string | null> {
    const names = this.members.get(roomId);
    if (names?.has(userId)) return names.get(userId) ?? null;
    let name: string | null = null;
    try {
      name = str((await this.opts.client.memberState(roomId, userId, signal)).displayname);
    } catch (err) {
      if (isAuthError(err)) throw err;
      // A missing member event is fine: fall back to the user id.
    }
    this.rememberMembers(roomId, [{ type: "m.room.member", state_key: userId, content: { displayname: name } }]);
    return name;
  }

  private async processRoom(
    roomId: string,
    room: JoinedRoom,
    signal?: AbortSignal,
  ): Promise<{ stored: number; duplicates: number; encrypted: number; skipped: boolean }> {
    const stateEvents = room.state?.events ?? [];
    const timeline = room.timeline?.events ?? [];
    let info = this.roomInfo(roomId);
    if (!info) {
      // First sight of this room. A full sync carries its state; an incremental one may not, so ask.
      const known = bridgeInfo([...stateEvents, ...timeline])
        ? [...stateEvents, ...timeline]
        : await this.opts.client.roomState(roomId, signal);
      info = this.applyInfo({ network: null }, known);
      this.rememberMembers(roomId, known);
    }
    info = this.applyInfo(info, [...stateEvents, ...timeline.filter((e) => e.state_key !== undefined)]);
    this.saveRoomInfo(roomId, info);
    this.rememberMembers(roomId, stateEvents);

    if (!this.allowed(info)) return { stored: 0, duplicates: 0, encrypted: 0, skipped: true };

    // How far back to keep: the backfill window, reaching further back only to close a gap since the
    // last stored message (the hub was down longer than the window).
    const cutoff = this.now() - this.opts.backfillDays * 86_400_000;
    const latest = this.opts.store.latestSentAt("matrix", roomId);
    const keepFrom = latest === null ? cutoff : Math.min(latest, cutoff);

    let events = timeline;
    if (room.timeline?.limited && room.timeline.prev_batch && (timeline[0]?.origin_server_ts ?? 0) > keepFrom) {
      events = [...(await this.backfill(roomId, room.timeline.prev_batch, keepFrom, signal)), ...timeline];
    }

    const messages: NewMessage[] = [];
    let encrypted = 0;
    for (const ev of events) {
      if (ev.type === "m.room.member") {
        this.rememberMembers(roomId, [ev]);
        continue;
      }
      if ((ev.origin_server_ts ?? 0) < keepFrom) continue;
      if (ev.type === "m.room.encrypted") {
        encrypted++;
        continue;
      }
      const m = await this.toMessage(roomId, info, ev, signal);
      if (m) messages.push(m);
    }
    if (encrypted && !this.encryptedLogged.has(roomId)) {
      this.encryptedLogged.add(roomId);
      this.log(
        `matrix: ${roomId} is end-to-end encrypted, which the hub cannot read. ` +
          "Turn encryption off in the bridge's config for bridged rooms.",
      );
    }
    const stored = messages.length ? this.opts.store.insertMany(messages) : 0;
    return { stored, duplicates: messages.length - stored, encrypted, skipped: false };
  }

  /** Older events of one room, oldest first, back to `keepFrom` or the page limit. */
  private async backfill(roomId: string, from: string, keepFrom: number, signal?: AbortSignal): Promise<MatrixEvent[]> {
    const pages: MatrixEvent[][] = [];
    let token: string | undefined = from;
    for (let page = 0; page < MAX_BACKFILL_PAGES && token; page++) {
      const res = await this.opts.client.messagesBefore(roomId, token, HISTORY_FILTER, signal);
      this.rememberMembers(roomId, res.state ?? []);
      const chunk = res.chunk ?? [];
      if (!chunk.length) break;
      pages.push([...chunk].reverse());
      if (chunk.some((e) => (e.origin_server_ts ?? 0) < keepFrom)) break;
      token = res.end;
    }
    return pages.reverse().flat();
  }

  private async toMessage(
    roomId: string,
    info: RoomInfo,
    ev: MatrixEvent,
    signal?: AbortSignal,
  ): Promise<NewMessage | null> {
    if (ev.type !== "m.room.message" || !ev.event_id || !ev.sender || !ev.origin_server_ts) return null;
    // The bridge bot's notices ("Connected to Discord") are about the bridge, not messages.
    if (info.bridgebot && ev.sender === info.bridgebot) return null;
    const body = messageBody(obj(ev.content));
    if (body === null) return null;
    const isFromMe = ev.sender === this.opts.userId;
    const senderName = isFromMe ? null : await this.displayName(roomId, ev.sender, signal);
    return {
      source: "matrix",
      network: info.network!,
      externalId: ev.event_id,
      chatId: roomId,
      chatName: info.name ?? null,
      sender: ev.sender,
      senderName,
      isFromMe,
      body,
      kind: "message",
      sentAt: ev.origin_server_ts,
      device: null,
    };
  }
}

/** An error's message plus the network cause fetch hides behind "fetch failed". */
function describe(err: unknown): string {
  const e = err as Error & { cause?: { code?: string; message?: string } };
  const cause = e.cause?.code ?? e.cause?.message;
  return cause ? `${e.message}: ${cause}` : e.message;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        resolve();
      },
      { once: true },
    );
  });
}
