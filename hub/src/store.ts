import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";

export type MessageKind = "message" | "notification";

/** One normalised message or notification, whatever network it came from. */
export interface NewMessage {
  /** Which hub component produced it: "companion" (the ingest endpoint) or "matrix" (bridged rooms). */
  source: string;
  /** Network or app it belongs to, e.g. "imessage", "sms", "rcs", "whatsapp", "com.burbn.instagram". */
  network: string;
  /** Stable id within the source, used to drop duplicates. */
  externalId: string;
  chatId: string;
  chatName?: string | null;
  sender?: string | null;
  senderName?: string | null;
  isFromMe?: boolean;
  body?: string | null;
  kind?: MessageKind;
  /** Unix time in milliseconds. */
  sentAt: number;
  /** Device that forwarded it, e.g. "liam-iphone". */
  device?: string | null;
}

export interface StoredMessage {
  id: number;
  source: string;
  network: string;
  chat_id: string;
  chat_name: string | null;
  sender: string | null;
  sender_name: string | null;
  is_from_me: number;
  body: string | null;
  kind: MessageKind;
  sent_at: number;
  device: string | null;
}

export interface ConversationSummary {
  network: string;
  chat_id: string;
  chat_name: string | null;
  last_message_id: number;
  last_sent_at: number;
  last_sender_name: string | null;
  last_sender: string | null;
  last_body: string | null;
  last_is_from_me: number;
  message_count: number;
}

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY,
  source TEXT NOT NULL,
  network TEXT NOT NULL,
  external_id TEXT NOT NULL,
  chat_id TEXT NOT NULL,
  chat_name TEXT,
  sender TEXT,
  sender_name TEXT,
  is_from_me INTEGER NOT NULL DEFAULT 0,
  body TEXT,
  kind TEXT NOT NULL DEFAULT 'message',
  sent_at INTEGER NOT NULL,
  ingested_at INTEGER NOT NULL,
  UNIQUE (source, external_id)
);
CREATE INDEX IF NOT EXISTS messages_sent_at ON messages (sent_at);
CREATE INDEX IF NOT EXISTS messages_chat ON messages (network, chat_id, sent_at);
CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5 (
  body, sender_name, chat_name, content = 'messages', content_rowid = 'id'
);
CREATE TRIGGER IF NOT EXISTS messages_ai AFTER INSERT ON messages BEGIN
  INSERT INTO messages_fts (rowid, body, sender_name, chat_name)
  VALUES (new.id, new.body, new.sender_name, new.chat_name);
END;
CREATE TRIGGER IF NOT EXISTS messages_ad AFTER DELETE ON messages BEGIN
  INSERT INTO messages_fts (messages_fts, rowid, body, sender_name, chat_name)
  VALUES ('delete', old.id, old.body, old.sender_name, old.chat_name);
END;
CREATE TABLE IF NOT EXISTS state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

const MESSAGE_COLUMNS =
  "id, source, network, chat_id, chat_name, sender, sender_name, is_from_me, body, kind, sent_at, device";

/** Columns added after the first release. Applied in order to stores created by older versions. */
const ADDED_COLUMNS: Array<{ name: string; ddl: string }> = [
  { name: "device", ddl: "ALTER TABLE messages ADD COLUMN device TEXT" },
];

/** Derive a stable id for items that arrive without one (for example from a Shortcuts automation). */
export function contentId(parts: Array<string | number | null | undefined>): string {
  return createHash("sha256")
    .update(parts.map((p) => String(p ?? "")).join("\u0000"))
    .digest("hex")
    .slice(0, 32);
}

/**
 * Turn free text into an FTS5 query that cannot fail on syntax: every word becomes a quoted
 * prefix term, so quotes, colons or operators in what Claude passes are treated as text.
 */
export function toFtsQuery(input: string): string | null {
  const terms = input
    .split(/\s+/)
    .map((t) => t.replace(/"/g, "").trim())
    .filter(Boolean)
    .slice(0, 16);
  if (terms.length === 0) return null;
  return terms.map((t) => `"${t}"*`).join(" ");
}

/**
 * Networks are stored lower-cased (ingest lower-cases them), so filters are too: a caller may pass the
 * bundle id as the app sends it, e.g. "net.whatsapp.WhatsApp".
 */
function normaliseNetwork(network: string): string {
  return network.trim().toLowerCase();
}

export class Store {
  readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA busy_timeout = 5000;");
    this.db.exec(SCHEMA);
    this.migrate();
  }

  private migrate(): void {
    const existing = new Set(
      (this.db.prepare("PRAGMA table_info(messages)").all() as Array<{ name: string }>).map((c) => c.name),
    );
    for (const column of ADDED_COLUMNS) {
      if (!existing.has(column.name)) this.db.exec(column.ddl);
    }
  }

  close(): void {
    this.db.close();
  }

  /** Insert messages, ignoring ones already stored. Returns how many were new. */
  insertMany(items: NewMessage[]): number {
    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO messages
        (source, network, external_id, chat_id, chat_name, sender, sender_name,
         is_from_me, body, kind, sent_at, ingested_at, device)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const now = Date.now();
    let inserted = 0;
    this.db.exec("BEGIN");
    try {
      for (const m of items) {
        const r = stmt.run(
          m.source,
          m.network,
          m.externalId,
          m.chatId,
          m.chatName ?? null,
          m.sender ?? null,
          m.senderName ?? null,
          m.isFromMe ? 1 : 0,
          m.body ?? null,
          m.kind ?? "message",
          Math.trunc(m.sentAt),
          now,
          m.device ?? null,
        );
        inserted += Number(r.changes);
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
    return inserted;
  }

  getState(key: string): string | null {
    const row = this.db.prepare("SELECT value FROM state WHERE key = ?").get(key) as
      | { value: string }
      | undefined;
    return row?.value ?? null;
  }

  setState(key: string, value: string): void {
    this.db
      .prepare(
        "INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      )
      .run(key, value);
  }

  /** Incoming messages with an id above `sinceId`, oldest first. */
  newMessages(sinceId: number, limit: number, network?: string): StoredMessage[] {
    const params: Array<string | number> = [sinceId];
    let where = "id > ? AND is_from_me = 0";
    if (network) {
      where += " AND network = ?";
      params.push(normaliseNetwork(network));
    }
    params.push(limit);
    return this.db
      .prepare(`SELECT ${MESSAGE_COLUMNS} FROM messages WHERE ${where} ORDER BY id ASC LIMIT ?`)
      .all(...params) as unknown as StoredMessage[];
  }

  countNewMessages(sinceId: number, network?: string): number {
    const params: Array<string | number> = [sinceId];
    let where = "id > ? AND is_from_me = 0";
    if (network) {
      where += " AND network = ?";
      params.push(normaliseNetwork(network));
    }
    const row = this.db.prepare(`SELECT COUNT(*) AS n FROM messages WHERE ${where}`).get(...params) as {
      n: number;
    };
    return Number(row.n);
  }

  /** Time of the newest stored message from one source in one conversation, or null if there is none. */
  latestSentAt(source: string, chatId: string): number | null {
    const row = this.db
      .prepare("SELECT MAX(sent_at) AS t FROM messages WHERE source = ? AND chat_id = ?")
      .get(source, chatId) as { t: number | null };
    return row.t === null ? null : Number(row.t);
  }

  maxId(): number {
    const row = this.db.prepare("SELECT COALESCE(MAX(id), 0) AS m FROM messages").get() as { m: number };
    return Number(row.m);
  }

  recentConversations(limit: number, network?: string): ConversationSummary[] {
    const params: Array<string | number> = [];
    let where = "";
    if (network) {
      where = "WHERE network = ?";
      params.push(normaliseNetwork(network));
    }
    params.push(limit);
    return this.db
      .prepare(
        `WITH last AS (
           SELECT network, chat_id, MAX(id) AS last_id, COUNT(*) AS n
           FROM messages ${where}
           GROUP BY network, chat_id
         )
         SELECT m.network, m.chat_id, m.chat_name, m.id AS last_message_id, m.sent_at AS last_sent_at,
                m.sender_name AS last_sender_name, m.sender AS last_sender, m.body AS last_body,
                m.is_from_me AS last_is_from_me, last.n AS message_count
         FROM last JOIN messages m ON m.id = last.last_id
         ORDER BY m.sent_at DESC
         LIMIT ?`,
      )
      .all(...params) as unknown as ConversationSummary[];
  }

  /** Messages of one conversation, newest `limit` returned oldest first. */
  conversation(network: string, chatId: string, limit: number, beforeId?: number): StoredMessage[] {
    const params: Array<string | number> = [normaliseNetwork(network), chatId];
    let where = "network = ? AND chat_id = ?";
    if (beforeId !== undefined) {
      where += " AND id < ?";
      params.push(beforeId);
    }
    params.push(limit);
    const rows = this.db
      .prepare(`SELECT ${MESSAGE_COLUMNS} FROM messages WHERE ${where} ORDER BY sent_at DESC, id DESC LIMIT ?`)
      .all(...params) as unknown as StoredMessage[];
    return rows.reverse();
  }

  search(query: string, limit: number, network?: string): StoredMessage[] {
    const fts = toFtsQuery(query);
    if (!fts) return [];
    const params: Array<string | number> = [fts];
    let extra = "";
    if (network) {
      extra = "AND m.network = ?";
      params.push(normaliseNetwork(network));
    }
    params.push(limit);
    const cols = MESSAGE_COLUMNS.split(", ").map((c) => `m.${c}`).join(", ");
    return this.db
      .prepare(
        `SELECT ${cols} FROM messages_fts f JOIN messages m ON m.id = f.rowid
         WHERE messages_fts MATCH ? ${extra}
         ORDER BY m.sent_at DESC LIMIT ?`,
      )
      .all(...params) as unknown as StoredMessage[];
  }

  sourceSummary(): Array<{ source: string; network: string; messages: number; last_sent_at: number }> {
    return this.db
      .prepare(
        `SELECT source, network, COUNT(*) AS messages, MAX(sent_at) AS last_sent_at
         FROM messages GROUP BY source, network ORDER BY last_sent_at DESC`,
      )
      .all() as unknown as Array<{ source: string; network: string; messages: number; last_sent_at: number }>;
  }
}
