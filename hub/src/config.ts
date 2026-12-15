import { homedir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync, existsSync, chmodSync, readdirSync, rmSync } from "node:fs";
import { randomBytes } from "node:crypto";
import type { MatrixSession } from "./matrix.js";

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

function newToken(path: string): string {
  const value = randomBytes(32).toString("base64url");
  writeFileSync(path, value + "\n", { mode: 0o600 });
  chmodSync(path, 0o600);
  return value;
}

/** Bearer token Claude sends to the HTTP MCP endpoint. It can read messages but not post them. */
export function mcpToken(): string {
  const fromEnv = process.env.MESSAGINGMCP_MCP_TOKEN;
  if (fromEnv) return fromEnv;
  const path = join(dataDir(), "mcp-token");
  return existsSync(path) ? readFileSync(path, "utf8").trim() : newToken(path);
}

/** Device names double as file names, so keep them to a safe, readable set. */
const DEVICE_NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function isValidDeviceName(name: string): boolean {
  return DEVICE_NAME.test(name);
}

/** One file per device under ingest-tokens/, so a lost phone can be revoked without touching the others. */
function ingestTokenDir(): string {
  const dir = join(dataDir(), "ingest-tokens");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return dir;
}

function deviceTokenPath(device: string): string {
  if (!isValidDeviceName(device)) {
    throw new Error(`invalid device name "${device}": use lower-case letters, digits, dot, dash or underscore`);
  }
  return join(ingestTokenDir(), `${device}.token`);
}

/**
 * Bearer token a device (the IosMessagingHub app on one phone) sends to the ingest endpoint.
 * It can write messages but not read them. Created on first use.
 */
export function ingestToken(device: string): string {
  const path = deviceTokenPath(device);
  return existsSync(path) ? readFileSync(path, "utf8").trim() : newToken(path);
}

/** Replaces a device's token; the old one stops working on the next request. */
export function rotateIngestToken(device: string): string {
  return newToken(deviceTokenPath(device));
}

/** Deletes a device's token. Returns false if the device had none. */
export function revokeIngestToken(device: string): boolean {
  const path = deviceTokenPath(device);
  if (!existsSync(path)) return false;
  rmSync(path);
  return true;
}

/** Every device token, read fresh each call so new and revoked devices apply without a restart. */
export function ingestTokens(): Map<string, string> {
  const tokens = new Map<string, string>();
  for (const file of readdirSync(ingestTokenDir()).sort()) {
    const device = file.endsWith(".token") ? file.slice(0, -".token".length) : "";
    if (!isValidDeviceName(device)) continue;
    const value = readFileSync(join(ingestTokenDir(), file), "utf8").trim();
    if (value) tokens.set(device, value);
  }
  return tokens;
}

/** Where `messagingmcp matrix login` keeps the hub's Matrix session (homeserver, user, access token). */
export function matrixSessionPath(): string {
  return join(dataDir(), "matrix-session.json");
}

/** The saved Matrix session, or null when the hub has never logged in (the Matrix source stays off). */
export function readMatrixSession(): MatrixSession | null {
  const path = matrixSessionPath();
  if (!existsSync(path)) return null;
  const parsed = JSON.parse(readFileSync(path, "utf8")) as Partial<MatrixSession>;
  if (!parsed.homeserver || !parsed.user_id || !parsed.access_token) {
    throw new Error(`${path} is incomplete; log in again with: messagingmcp matrix login`);
  }
  return parsed as MatrixSession;
}

export function writeMatrixSession(session: MatrixSession): void {
  const path = matrixSessionPath();
  writeFileSync(path, JSON.stringify(session, null, 2) + "\n", { mode: 0o600 });
  chmodSync(path, 0o600);
}

export function deleteMatrixSession(): boolean {
  const path = matrixSessionPath();
  if (!existsSync(path)) return false;
  rmSync(path);
  return true;
}

export interface MatrixSettings {
  /** Only these networks are stored, e.g. ["discord"]. Empty: every bridged network not on the blocklist. */
  networks: string[];
  /** Days of history copied the first time a room is seen. */
  backfillDays: number;
}

/**
 * Matrix source settings from the environment:
 *   MESSAGINGMCP_MATRIX_NETWORKS       comma-separated networks to store, e.g. "discord" (default: all bridged)
 *   MESSAGINGMCP_MATRIX_BACKFILL_DAYS  days of history on first sight of a room (default 3, 0 for none)
 */
export function matrixSettings(env: NodeJS.ProcessEnv = process.env): MatrixSettings {
  const networks = (env.MESSAGINGMCP_MATRIX_NETWORKS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const raw = env.MESSAGINGMCP_MATRIX_BACKFILL_DAYS;
  const days = raw === undefined || raw.trim() === "" ? 3 : Number(raw);
  if (!Number.isFinite(days) || days < 0 || days > 365) {
    throw new Error(`MESSAGINGMCP_MATRIX_BACKFILL_DAYS must be a number of days from 0 to 365 (got "${raw}")`);
  }
  return { networks, backfillDays: days };
}
