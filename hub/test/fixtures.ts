import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "messagingmcp-test-"));
}

/** Build a typedstream-style attributedBody blob the way Messages archives an NSAttributedString. */
export function attributedBody(text: string): Uint8Array {
  const utf8 = Buffer.from(text, "utf8");
  let len: Buffer;
  if (utf8.length < 0x80) len = Buffer.from([utf8.length]);
  else if (utf8.length <= 0xffff) {
    len = Buffer.alloc(3);
    len[0] = 0x81;
    len.writeUInt16LE(utf8.length, 1);
  } else {
    len = Buffer.alloc(5);
    len[0] = 0x82;
    len.writeUInt32LE(utf8.length, 1);
  }
  return Buffer.concat([
    Buffer.from([0x04, 0x0b]),
    Buffer.from("streamtyped", "latin1"),
    Buffer.from([0x81, 0xe8, 0x03, 0x84, 0x01, 0x40, 0x84, 0x84, 0x84]),
    Buffer.from([0x12]),
    Buffer.from("NSAttributedString", "latin1"),
    Buffer.from([0x00, 0x84, 0x84, 0x08]),
    Buffer.from("NSObject", "latin1"),
    Buffer.from([0x00, 0x85, 0x92, 0x84, 0x84, 0x84, 0x08]),
    Buffer.from("NSString", "latin1"),
    Buffer.from([0x01, 0x94, 0x84, 0x01, 0x2b]),
    len,
    utf8,
    Buffer.from([0x86, 0x84, 0x02, 0x69, 0x49, 0x01]),
  ]);
}

/** Nanoseconds since 2001-01-01, as modern chat.db stores dates. */
export function appleNs(unixMs: number): bigint {
  return BigInt(unixMs - 978_307_200_000) * 1_000_000n;
}

/** A cut-down chat.db with the tables and columns the hub reads. */
export function createChatDb(path: string): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE handle (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL, service TEXT);
    CREATE TABLE chat (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT, chat_identifier TEXT,
                       display_name TEXT, service_name TEXT, style INTEGER);
    CREATE TABLE message (ROWID INTEGER PRIMARY KEY AUTOINCREMENT, guid TEXT UNIQUE NOT NULL, text TEXT,
                          attributedBody BLOB, handle_id INTEGER DEFAULT 0, service TEXT, date INTEGER,
                          is_from_me INTEGER DEFAULT 0, associated_message_type INTEGER DEFAULT 0,
                          item_type INTEGER DEFAULT 0, cache_has_attachments INTEGER DEFAULT 0);
    CREATE TABLE chat_message_join (chat_id INTEGER, message_id INTEGER, message_date INTEGER DEFAULT 0,
                                    PRIMARY KEY (chat_id, message_id));
  `);
  return db;
}

export interface FixtureMessage {
  guid: string;
  text?: string | null;
  body?: Uint8Array | null;
  handleId: number;
  chatId: number;
  service?: string;
  date: bigint;
  isFromMe?: boolean;
  associatedType?: number;
  itemType?: number;
  attachments?: boolean;
}

export function addMessage(db: DatabaseSync, m: FixtureMessage): void {
  const r = db
    .prepare(
      `INSERT INTO message (guid, text, attributedBody, handle_id, service, date, is_from_me,
                            associated_message_type, item_type, cache_has_attachments)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      m.guid,
      m.text ?? null,
      m.body ?? null,
      m.handleId,
      m.service ?? "iMessage",
      m.date,
      m.isFromMe ? 1 : 0,
      m.associatedType ?? 0,
      m.itemType ?? 0,
      m.attachments ? 1 : 0,
    );
  db.prepare("INSERT INTO chat_message_join (chat_id, message_id) VALUES (?, ?)").run(m.chatId, r.lastInsertRowid);
}

/** A minimal Contacts database laid out like ~/Library/Application Support/AddressBook/Sources/<id>/. */
export function createAddressBook(dir: string, entries: Array<{ first: string; last?: string; phone?: string; email?: string }>): void {
  const sourceDir = join(dir, "Sources", "ABC-123");
  mkdirSync(sourceDir, { recursive: true });
  const db = new DatabaseSync(join(sourceDir, "AddressBook-v22.abcddb"));
  db.exec(`
    CREATE TABLE ZABCDRECORD (Z_PK INTEGER PRIMARY KEY, ZFIRSTNAME TEXT, ZLASTNAME TEXT, ZORGANIZATION TEXT);
    CREATE TABLE ZABCDPHONENUMBER (Z_PK INTEGER PRIMARY KEY, ZOWNER INTEGER, ZFULLNUMBER TEXT);
    CREATE TABLE ZABCDEMAILADDRESS (Z_PK INTEGER PRIMARY KEY, ZOWNER INTEGER, ZADDRESS TEXT);
  `);
  for (const e of entries) {
    const r = db.prepare("INSERT INTO ZABCDRECORD (ZFIRSTNAME, ZLASTNAME) VALUES (?, ?)").run(e.first, e.last ?? null);
    if (e.phone) db.prepare("INSERT INTO ZABCDPHONENUMBER (ZOWNER, ZFULLNUMBER) VALUES (?, ?)").run(r.lastInsertRowid, e.phone);
    if (e.email) db.prepare("INSERT INTO ZABCDEMAILADDRESS (ZOWNER, ZADDRESS) VALUES (?, ?)").run(r.lastInsertRowid, e.email);
  }
  db.close();
}
