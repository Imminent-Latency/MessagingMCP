import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync } from "node:fs";
import { randomBytes } from "node:crypto";

/** Where the hub keeps its own state. Override with MESSAGINGMCP_HOME. */
export function dataDir(): string {
  const dir =
    process.env.MESSAGINGMCP_HOME ??
    (process.platform === "darwin"
      ? join(homedir(), "Library", "Application Support", "MessagingMCP")
      : join(homedir(), ".messagingmcp"));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function storePath(): string {
  return process.env.MESSAGINGMCP_STORE ?? join(dataDir(), "store.sqlite");
}

/** Messages.app database. Reading it requires Full Disk Access for the process that runs the hub. */
export function chatDbPath(): string {
  return process.env.MESSAGINGMCP_CHAT_DB ?? join(homedir(), "Library", "Messages", "chat.db");
}

/** Folder holding the macOS Contacts databases, used to turn handles into names. */
export function addressBookDir(): string {
  return (
    process.env.MESSAGINGMCP_ADDRESSBOOK_DIR ??
    join(homedir(), "Library", "Application Support", "AddressBook")
  );
}

/**
 * Networks or app identifiers that the hub refuses to store, whatever a companion sends.
 * Signal is excluded by default so that mirrored notification previews never land in the store.
 * Extend with MESSAGINGMCP_BLOCKLIST (comma separated, matched case-insensitively as substrings).
 */
export function blocklist(): string[] {
  const defaults = ["signal", "org.whispersystems"];
  const extra = (process.env.MESSAGINGMCP_BLOCKLIST ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return [...defaults, ...extra];
}

/** Bearer token that companion devices must send to the ingest endpoint. Created on first use. */
export function ingestToken(): string {
  if (process.env.MESSAGINGMCP_INGEST_TOKEN) return process.env.MESSAGINGMCP_INGEST_TOKEN;
  const file = join(dataDir(), "ingest-token");
  if (existsSync(file)) return readFileSync(file, "utf8").trim();
  const token = randomBytes(32).toString("base64url");
  writeFileSync(file, token + "\n", { mode: 0o600 });
  chmodSync(file, 0o600);
  return token;
}
