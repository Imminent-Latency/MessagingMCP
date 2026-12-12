import { DatabaseSync } from "node:sqlite";
import { Store, type NewMessage } from "../store.js";
import { decodeAttributedBody } from "./attributed-body.js";
import { normaliseHandle } from "./contacts.js";

/** Seconds between the Unix epoch and Apple's reference date, 2001-01-01 UTC. */
const APPLE_EPOCH_MS = 978_307_200_000;

/** chat.db stores dates as nanoseconds since 2001 on modern macOS, seconds on old versions. */
export function appleDateToUnixMs(value: number | bigint | null): number {
  if (value === null || value === undefined) return 0;
  const n = Number(value);
  if (n === 0) return 0;
  return n > 1e11 ? Math.round(n / 1e6) + APPLE_EPOCH_MS : n * 1000 + APPLE_EPOCH_MS;
}

/**
 * The same conversion done inside SQLite. Nanosecond dates (around 8e17) exceed what node:sqlite
 * will return as a JavaScript number, so the query divides them down to milliseconds first.
 */
const DATE_MS_SINCE_2001 =
  "CASE WHEN m.date > 100000000000 THEN m.date / 1000000 ELSE m.date * 1000 END";

function networkFor(service: string | null): string {
  switch ((service ?? "").toLowerCase()) {
    case "sms":
      return "sms";
    case "rcs":
      return "rcs";
    default:
      return "imessage";
  }
}

interface ChatDbRow {
  rowid: number;
  guid: string;
  text: string | null;
  attributedBody: Uint8Array | null;
  date_ms_2001: number | null;
  is_from_me: number;
  service: string | null;
  cache_has_attachments: number;
  handle: string | null;
  chat_identifier: string | null;
  display_name: string | null;
}

export interface ImessageSyncResult {
  inserted: number;
  scanned: number;
  lastRowId: number;
}

const CURSOR_KEY = "imessage.last_rowid";

/**
 * Copy new messages from Messages.app's chat.db into the store. The database is opened read-only;
 * the hub never writes to it. Tapbacks and group-membership events are skipped.
 */
export function syncImessage(
  store: Store,
  chatDbPath: string,
  options: { contacts?: Map<string, string>; batchSize?: number; maxBatches?: number } = {},
): ImessageSyncResult {
  const batchSize = options.batchSize ?? 500;
  const maxBatches = options.maxBatches ?? 1000;
  const contacts = options.contacts ?? new Map<string, string>();
  const nameFor = (handle: string | null) => (handle ? contacts.get(normaliseHandle(handle)) ?? null : null);

  const src = new DatabaseSync(chatDbPath, { readOnly: true });
  let lastRowId = Number(store.getState(CURSOR_KEY) ?? "0");
  let inserted = 0;
  let scanned = 0;
  try {
    const stmt = src.prepare(`
      SELECT m.ROWID AS rowid, m.guid, m.text, m.attributedBody, ${DATE_MS_SINCE_2001} AS date_ms_2001, m.is_from_me, m.service,
             m.cache_has_attachments, h.id AS handle, c.chat_identifier, c.display_name
      FROM message m
      LEFT JOIN handle h ON h.ROWID = m.handle_id
      LEFT JOIN chat_message_join cmj ON cmj.message_id = m.ROWID
      LEFT JOIN chat c ON c.ROWID = cmj.chat_id
      WHERE m.ROWID > ?
        AND COALESCE(m.associated_message_type, 0) = 0
        AND COALESCE(m.item_type, 0) = 0
      ORDER BY m.ROWID ASC
      LIMIT ?`);

    for (let batch = 0; batch < maxBatches; batch++) {
      const rows = stmt.all(lastRowId, batchSize) as unknown as ChatDbRow[];
      if (rows.length === 0) break;
      const items: NewMessage[] = [];
      for (const row of rows) {
        scanned++;
        lastRowId = Math.max(lastRowId, Number(row.rowid));
        let body = row.text && row.text.length > 0 ? row.text : decodeAttributedBody(row.attributedBody);
        // U+FFFC is the placeholder Messages uses where an attachment sits in the text.
        if (body) body = body.replace(/￼/g, "").trim();
        if (row.cache_has_attachments) body = body ? `${body} [attachment]` : "[attachment]";
        const chatId = row.chat_identifier ?? row.handle ?? `unknown:${row.rowid}`;
        const isGroup = Boolean(row.display_name) || chatId.startsWith("chat");
        items.push({
          source: "imessage",
          network: networkFor(row.service),
          externalId: row.guid,
          chatId,
          chatName: row.display_name || (isGroup ? null : nameFor(chatId)) || null,
          sender: row.is_from_me ? null : row.handle,
          senderName: row.is_from_me ? "me" : nameFor(row.handle),
          isFromMe: row.is_from_me === 1,
          body: body ?? null,
          kind: "message",
          sentAt: row.date_ms_2001 ? Number(row.date_ms_2001) + APPLE_EPOCH_MS : 0,
        });
      }
      inserted += store.insertMany(items);
      store.setState(CURSOR_KEY, String(lastRowId));
      if (rows.length < batchSize) break;
    }
  } finally {
    src.close();
  }
  return { inserted, scanned, lastRowId };
}
