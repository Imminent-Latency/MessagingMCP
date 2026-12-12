import { test } from "node:test";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { join } from "node:path";
import { ingestToken, ingestTokens, revokeIngestToken, rotateIngestToken, isValidDeviceName } from "../src/config.js";
import { tempDir } from "./helpers.js";

test("creates, lists, rotates and revokes per-device ingest tokens", () => {
  const home = tempDir();
  process.env.MESSAGINGMCP_HOME = home;
  try {
    const phone = ingestToken("liam-iphone");
    assert.equal(ingestToken("liam-iphone"), phone, "stable once created");
    const ipad = ingestToken("liam-ipad");
    assert.notEqual(phone, ipad);
    assert.deepEqual([...ingestTokens()], [["liam-ipad", ipad], ["liam-iphone", phone]]);
    assert.equal(statSync(join(home, "ingest-tokens", "liam-iphone.token")).mode & 0o777, 0o600);

    const rotated = rotateIngestToken("liam-iphone");
    assert.notEqual(rotated, phone);
    assert.equal(ingestTokens().get("liam-iphone"), rotated);

    assert.equal(revokeIngestToken("liam-ipad"), true);
    assert.equal(revokeIngestToken("liam-ipad"), false);
    assert.deepEqual([...ingestTokens().keys()], ["liam-iphone"]);
  } finally {
    delete process.env.MESSAGINGMCP_HOME;
  }
});

test("rejects device names that are not safe file names", () => {
  assert.ok(isValidDeviceName("liam-iphone"));
  assert.ok(!isValidDeviceName("../mcp-token"));
  assert.ok(!isValidDeviceName("Liam iPhone"));
  assert.throws(() => ingestToken("../x"));
});
