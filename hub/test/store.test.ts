import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { Store, toFtsQuery, type NewMessage } from "../src/store.js";
import { tempDir } from "./fixtures.js";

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
