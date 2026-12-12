import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { Store, toFtsQuery, type NewMessage } from "../src/store.js";
import { tempDir } from "./helpers.js";

function msg(over: Partial<NewMessage>): NewMessage {
  return {
    source: "companion",
    network: "sms",
    externalId: Math.random().toString(36),
    chatId: "c1",
    body: "hello",
    sentAt: Date.now(),
    ...over,
  };
}

test("deduplicates on source and external id", () => {
  const store = new Store(join(tempDir(), "s.sqlite"));
  assert.equal(store.insertMany([msg({ externalId: "a" }), msg({ externalId: "a" })]), 1);
  assert.equal(store.insertMany([msg({ externalId: "a" })]), 0);
  assert.equal(store.insertMany([msg({ externalId: "a", source: "imessage" })]), 1);
  store.close();
});

test("search treats operators and quotes in the query as plain text", () => {
  const store = new Store(join(tempDir(), "s.sqlite"));
  store.insertMany([
    msg({ body: "Flight AB123 delayed to 9pm" }),
    msg({ body: "Lunch tomorrow?", senderName: "Priya" }),
  ]);
  assert.equal(store.search("flight delay", 10).length, 1);
  assert.equal(store.search("priya", 10).length, 1);
  assert.equal(store.search('NOT "drop table" OR :*', 10).length, 0);
  assert.equal(toFtsQuery("   "), null);
  store.close();
});

test("new messages exclude my own and respect the cursor", () => {
  const store = new Store(join(tempDir(), "s.sqlite"));
  store.insertMany([msg({ body: "one" }), msg({ body: "mine", isFromMe: true }), msg({ body: "two" })]);
  const all = store.newMessages(0, 10);
  assert.deepEqual(all.map((m) => m.body), ["one", "two"]);
  assert.deepEqual(store.newMessages(all[0].id, 10).map((m) => m.body), ["two"]);
  assert.equal(store.countNewMessages(0), 2);
  store.close();
});

test("upgrades a store created before the device column existed", () => {
  const path = join(tempDir(), "old.sqlite");
  const old = new DatabaseSync(path);
  old.exec(`CREATE TABLE messages (
    id INTEGER PRIMARY KEY, source TEXT NOT NULL, network TEXT NOT NULL, external_id TEXT NOT NULL,
    chat_id TEXT NOT NULL, chat_name TEXT, sender TEXT, sender_name TEXT, is_from_me INTEGER NOT NULL DEFAULT 0,
    body TEXT, kind TEXT NOT NULL DEFAULT 'message', sent_at INTEGER NOT NULL, ingested_at INTEGER NOT NULL,
    UNIQUE (source, external_id));
    INSERT INTO messages (source, network, external_id, chat_id, body, sent_at, ingested_at)
    VALUES ('companion', 'sms', 'old-1', 'c1', 'from before', 1, 1);`);
  old.close();
  const store = new Store(path);
  store.insertMany([msg({ body: "after", device: "liam-iphone" })]);
  const rows = store.newMessages(0, 10);
  assert.deepEqual(rows.map((r) => [r.body, r.device]), [["from before", null], ["after", "liam-iphone"]]);
  store.close();
});
