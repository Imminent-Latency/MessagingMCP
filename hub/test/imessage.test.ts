import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { Store } from "../src/store.js";
import { decodeAttributedBody } from "../src/sources/attributed-body.js";
import { appleDateToUnixMs, syncImessage } from "../src/sources/imessage.js";
import { loadContactNames, normaliseHandle } from "../src/sources/contacts.js";
import { addMessage, appleNs, attributedBody, createAddressBook, createChatDb, tempDir } from "./fixtures.js";

test("decodes short, long and very long attributedBody strings", () => {
  for (const text of ["hi", "é".repeat(100), "x".repeat(127), "y".repeat(128), "z".repeat(5000), "w".repeat(70_000)]) {
    assert.equal(decodeAttributedBody(attributedBody(text)), text, `length ${text.length}`);
  }
  assert.equal(decodeAttributedBody(null), null);
  assert.equal(decodeAttributedBody(Buffer.from("no class marker here")), null);
});

test("does not read past the end of a truncated blob", () => {
  const blob = attributedBody("a".repeat(300));
  assert.equal(decodeAttributedBody(blob.subarray(0, blob.length - 310)), null);
});

test("converts Apple nanosecond and second timestamps", () => {
  const ms = Date.UTC(2026, 11, 12, 9, 30);
  assert.equal(appleDateToUnixMs(appleNs(ms)), ms);
  assert.equal(appleDateToUnixMs((ms - 978_307_200_000) / 1000), ms);
  assert.equal(appleDateToUnixMs(0), 0);
});

test("normalises handles so Contacts and chat.db formats match", () => {
  assert.equal(normaliseHandle("+1 (415) 555-0100"), normaliseHandle("4155550100"));
  assert.equal(normaliseHandle("Alex@Example.com"), "alex@example.com");
});

test("syncs chat.db incrementally, resolves names, skips tapbacks", () => {
  const dir = tempDir();
  const chatDb = createChatDb(join(dir, "chat.db"));
  chatDb.exec(`
    INSERT INTO handle (id, service) VALUES ('+14155550100', 'iMessage'), ('+14155550199', 'SMS');
    INSERT INTO chat (guid, chat_identifier, display_name) VALUES
      ('any;-;+14155550100', '+14155550100', NULL),
      ('any;-;+14155550199', '+14155550199', NULL),
      ('any;+;chat123', 'chat123', 'Climbing crew');
  `);
  const t0 = Date.UTC(2026, 11, 11, 18, 0);
  addMessage(chatDb, { guid: "g1", text: "Dinner at 8?", handleId: 1, chatId: 1, date: appleNs(t0) });
  addMessage(chatDb, { guid: "g2", body: attributedBody("Long ".repeat(60)), handleId: 1, chatId: 1, date: appleNs(t0 + 1000) });
  addMessage(chatDb, { guid: "g3", text: "Sure", handleId: 0, chatId: 1, date: appleNs(t0 + 2000), isFromMe: true });
  addMessage(chatDb, { guid: "g4", text: "Loved “Sure”", handleId: 1, chatId: 1, date: appleNs(t0 + 3000), associatedType: 2000 });
  addMessage(chatDb, { guid: "g5", text: "Your code is 123456", handleId: 2, chatId: 2, service: "SMS", date: appleNs(t0 + 4000) });
  addMessage(chatDb, { guid: "g6", text: "￼", handleId: 1, chatId: 3, date: appleNs(t0 + 5000), attachments: true });

  const abDir = join(dir, "AddressBook");
  createAddressBook(abDir, [{ first: "Alex", last: "Rivera", phone: "+1 (415) 555-0100" }]);
  const contacts = loadContactNames(abDir);

  const store = new Store(join(dir, "store.sqlite"));
  const first = syncImessage(store, join(dir, "chat.db"), { contacts, batchSize: 2 });
  assert.equal(first.inserted, 5, "tapback skipped");

  const convo = store.conversation("imessage", "+14155550100", 10);
  assert.deepEqual(convo.map((m) => m.body), ["Dinner at 8?", "Long ".repeat(60).trim(), "Sure"]);
  assert.equal(convo[0].sender_name, "Alex Rivera");
  assert.equal(convo[0].chat_name, "Alex Rivera");
  assert.equal(convo[2].is_from_me, 1);
  assert.equal(convo[0].sent_at, t0);

  const sms = store.conversation("sms", "+14155550199", 10);
  assert.equal(sms.length, 1);
  assert.equal(sms[0].sender_name, null);

  const group = store.conversation("imessage", "chat123", 10);
  assert.equal(group[0].chat_name, "Climbing crew");
  assert.equal(group[0].body, "[attachment]");

  // Second run picks up only what is new.
  addMessage(chatDb, { guid: "g7", text: "See you there", handleId: 1, chatId: 1, date: appleNs(t0 + 6000) });
  const second = syncImessage(store, join(dir, "chat.db"), { contacts });
  assert.equal(second.inserted, 1);
  assert.equal(second.scanned, 1);

  chatDb.close();
  store.close();
});
