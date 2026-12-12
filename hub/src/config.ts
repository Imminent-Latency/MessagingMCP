import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync } from "node:fs";
import { randomBytes } from "node:crypto";

/**
 * Where the hub keeps its state. Override with MESSAGINGMCP_HOME; the systemd unit sets it to
 * /var/lib/messagingmcp. Otherwise $XDG_DATA_HOME/messagingmcp or ~/.local/share/messagingmcp.
 */
export function dataDir(): string {
  const dir =
    process.env.MESSAGINGMCP_HOME ??
    join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share"), "messagingmcp");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

export function storePath(): string {
  return process.env.MESSAGINGMCP_STORE ?? join(dataDir(), "store.sqlite");
}

/**
 * Networks or app identifiers that the hub refuses to store, whatever a device sends.
 * Signal is excluded by default so that forwarded notification previews never land in the store.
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

function token(file: string, envVar: string): string {
  const fromEnv = process.env[envVar];
  if (fromEnv) return fromEnv;
  const path = join(dataDir(), file);
  if (existsSync(path)) return readFileSync(path, "utf8").trim();
  const value = randomBytes(32).toString("base64url");
  writeFileSync(path, value + "\n", { mode: 0o600 });
  chmodSync(path, 0o600);
  return value;
}

/** Bearer token the iPhone app sends to the ingest endpoint. It can write messages but not read them. */
export function ingestToken(): string {
  return token("ingest-token", "MESSAGINGMCP_INGEST_TOKEN");
}

/** Bearer token Claude sends to the HTTP MCP endpoint. It can read messages but not post them. */
export function mcpToken(): string {
  return token("mcp-token", "MESSAGINGMCP_MCP_TOKEN");
}
