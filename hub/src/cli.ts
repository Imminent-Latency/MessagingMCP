#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Store } from "./store.js";
import { createMcpServer } from "./mcp-server.js";
import { createHubServer } from "./hub-server.js";
import { MatrixClient, MatrixSource } from "./matrix.js";
import {
  blocklist,
  deleteMatrixSession,
  ingestToken,
  ingestTokens,
  matrixSessionPath,
  matrixSettings,
  mcpToken,
  readMatrixSession,
  revokeIngestToken,
  rotateIngestToken,
  storePath,
  writeMatrixSession,
} from "./config.js";

const HELP = `messagingmcp <command> [options]

Commands
  serve                Run the hub's HTTP listener: the ingest endpoint for the iPhone app and,
                       unless --no-mcp, MCP over HTTP for Claude.
                       Publish it to the tailnet with: tailscale serve --bg 8765
                         --host <addr>     address to bind (default 127.0.0.1)
                         --port <n>        port (default 8765)
                         --no-mcp          do not serve /mcp
                         --no-matrix       do not sync Matrix, even when logged in
                       After matrix login, it also copies messages from bridged Matrix rooms.
  mcp                  Run the MCP server on stdio, e.g. over SSH: ssh hub messagingmcp mcp
  token ingest <device>  Print the ingest token for one device, e.g. liam-iphone (created on first use).
  token rotate <device>  Replace a device's ingest token.
  token revoke <device>  Delete a device's ingest token; that device can no longer post.
  token list             List devices that have an ingest token.
  token mcp              Print the token Claude sends to /mcp (created on first use).
  matrix login --homeserver <url> --user <user>
                       Log the hub in to Matrix as its own device (messagingmcp-hub). Reads the
                       password from the terminal or stdin; only the access token is kept.
  matrix status        Show the Matrix login and what has been copied.
  matrix logout        End the hub's Matrix device session and delete the saved token.
Token changes apply on the next request; no restart needed. Restart serve after matrix login.
`;

// Everything except MCP protocol traffic goes to stderr, because stdout carries the protocol in stdio mode.
const log = (line: string) => process.stderr.write(`[${new Date().toISOString()}] ${line}\n`);

function flag(args: string[], name: string): boolean {
  return args.includes(name);
}

function option(args: string[], name: string, fallback: string): string {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

function isLoopback(host: string): boolean {
  return host === "127.0.0.1" || host === "localhost" || host === "::1";
}

/** Tailscale hands out addresses from 100.64.0.0/10 (IPv4) and fd7a:115c:a1e0::/48 (IPv6). */
export function isTailscaleAddress(host: string): boolean {
  if (host.toLowerCase().startsWith("fd7a:115c:a1e0:")) return true;
  const m = host.match(/^100\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  return Boolean(m && Number(m[1]) >= 64 && Number(m[1]) <= 127);
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  switch (command) {
    case "serve": {
      const host = option(args, "--host", "127.0.0.1");
      const port = Number(option(args, "--port", "8765"));
      const serveMcp = !flag(args, "--no-mcp");
      const store = new Store(storePath());
      const server = createHubServer({
        store,
        ingestTokens,
        mcpToken: serveMcp ? mcpToken() : undefined,
        blocklist: blocklist(),
        log,
      });
      server.on("error", (err: NodeJS.ErrnoException) => {
        log(
          err.code === "EADDRINUSE"
            ? `serve: port ${port} on ${host} is already in use (is another hub running?). Pick one with --port.`
            : err.code === "EADDRNOTAVAIL"
              ? `serve: ${host} is not an address of this machine. Is Tailscale up? Check with: tailscale ip -4`
              : `serve: ${err.message}`,
        );
        process.exit(1);
      });
      server.listen(port, host, () => {
        log(`serve: ingest on http://${host}:${port}/v1/ingest`);
        if (serveMcp) log(`serve: MCP on http://${host}:${port}/mcp`);
        log(`serve: store ${storePath()}`);
        const devices = [...ingestTokens().keys()];
        log(
          devices.length
            ? `serve: devices with ingest tokens: ${devices.join(", ")}`
            : "serve: no device can post yet. Create a token with: messagingmcp token ingest <device>",
        );
      });
      if (!flag(args, "--no-matrix")) startMatrix(store);
      if (!isLoopback(host) && !isTailscaleAddress(host)) {
        log(
          `serve: warning: ${host} is neither loopback nor a Tailscale address. The listener is plain HTTP, ` +
            "so message content would cross that network unencrypted. Bind 127.0.0.1 and use tailscale serve.",
        );
      }
      return;
    }
    case "mcp": {
      const store = new Store(storePath());
      await createMcpServer({ store }).connect(new StdioServerTransport());
      log(`mcp: serving ${storePath()} on stdio`);
      return;
    }
    case "token": {
      const [which, device] = args;
      const usage = () => {
        process.stderr.write("Usage: messagingmcp token ingest|rotate|revoke <device> | token list | token mcp\n");
        process.exitCode = 1;
      };
      try {
        if (which === "mcp") {
          process.stdout.write(mcpToken() + "\n");
        } else if (which === "list") {
          for (const name of ingestTokens().keys()) process.stdout.write(name + "\n");
        } else if ((which === "ingest" || which === "rotate" || which === "revoke") && device) {
          if (which === "ingest") process.stdout.write(ingestToken(device) + "\n");
          if (which === "rotate") process.stdout.write(rotateIngestToken(device) + "\n");
          if (which === "revoke") {
            if (revokeIngestToken(device)) log(`token: revoked ${device}`);
            else {
              log(`token: ${device} has no ingest token`);
              process.exitCode = 1;
            }
          }
        } else {
          usage();
        }
      } catch (err) {
        log(`token: ${(err as Error).message}`);
        process.exitCode = 1;
      }
      return;
    }
    case "matrix": {
      try {
        await matrixCommand(args);
      } catch (err) {
        log(`matrix: ${(err as Error).message}`);
        process.exitCode = 1;
      }
      return;
    }
    default:
      process.stdout.write(HELP);
      process.exitCode = command && command !== "help" && command !== "--help" ? 1 : 0;
  }
}

/** Starts the Matrix source when the hub has a saved Matrix session. */
function startMatrix(store: Store): void {
  let session;
  try {
    session = readMatrixSession();
  } catch (err) {
    log(`matrix: ${(err as Error).message}`);
    return;
  }
  if (!session) return;
  const settings = matrixSettings();
  const source = new MatrixSource({
    store,
    client: new MatrixClient(session.homeserver, session.access_token),
    userId: session.user_id,
    blocklist: blocklist(),
    networks: settings.networks,
    backfillDays: settings.backfillDays,
    log,
  });
  log(
    `matrix: syncing ${session.user_id} from ${session.homeserver}` +
      (settings.networks.length ? ` (networks: ${settings.networks.join(", ")})` : " (all bridged networks)"),
  );
  void source.start();
}

/** Reads a password without echoing it on a terminal, or the first line of stdin when piped. */
async function readSecret(prompt: string): Promise<string> {
  const stdin = process.stdin;
  if (!stdin.isTTY) {
    const chunks: Buffer[] = [];
    for await (const chunk of stdin) chunks.push(chunk as Buffer);
    return Buffer.concat(chunks).toString("utf8").split(/\r?\n/)[0];
  }
  process.stderr.write(prompt);
  stdin.setRawMode(true);
  stdin.resume();
  return new Promise((resolve, reject) => {
    let value = "";
    const done = (err?: Error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off("data", onData);
      process.stderr.write("\n");
      if (err) reject(err);
      else resolve(value);
    };
    const onData = (data: Buffer) => {
      for (const ch of data.toString("utf8")) {
        if (ch === "\r" || ch === "\n") return done();
        if (ch === "\u0003") return done(new Error("cancelled"));
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on("data", onData);
  });
}

async function matrixCommand(args: string[]): Promise<void> {
  const [which] = args;
  if (which === "login") {
    const homeserver = option(args, "--homeserver", "");
    const user = option(args, "--user", "");
    if (!homeserver || !user) {
      throw new Error("usage: messagingmcp matrix login --homeserver <url> --user <user>");
    }
    const client = new MatrixClient(homeserver, null);
    const password = await readSecret(`Matrix password for ${user}: `);
    if (!password) throw new Error("no password given");
    const session = await client.login(user, password);
    writeMatrixSession(session);
    log(`matrix: logged in as ${session.user_id} (device ${session.device_id ?? "unknown"}); saved ${matrixSessionPath()}`);
    log("matrix: restart serve to start syncing (systemctl restart messagingmcp)");
    return;
  }
  if (which === "status") {
    const session = readMatrixSession();
    if (!session) {
      process.stdout.write("Not logged in to Matrix. Run: messagingmcp matrix login --homeserver <url> --user <user>\n");
      return;
    }
    const who = await new MatrixClient(session.homeserver, session.access_token).whoami();
    const store = new Store(storePath());
    try {
      const rows = store.sourceSummary().filter((r) => r.source === "matrix");
      const lines = [
        `homeserver: ${session.homeserver}`,
        `user: ${who.user_id} (device ${who.device_id ?? session.device_id ?? "unknown"})`,
        `synced: ${store.getState("matrix.next_batch") ? "yes" : "not yet"}`,
        ...(rows.length
          ? rows.map((r) => `${r.network}: ${r.messages} messages, latest ${new Date(r.last_sent_at).toISOString()}`)
          : ["no Matrix messages stored yet"]),
      ];
      process.stdout.write(lines.join("\n") + "\n");
    } finally {
      store.close();
    }
    return;
  }
  if (which === "logout") {
    const session = readMatrixSession();
    if (!session) {
      log("matrix: not logged in");
      return;
    }
    try {
      await new MatrixClient(session.homeserver, session.access_token).logout();
    } catch (err) {
      log(`matrix: the homeserver did not confirm the logout (${(err as Error).message}); deleting the token anyway`);
    }
    deleteMatrixSession();
    log("matrix: logged out and deleted the saved token; restart serve to stop syncing");
    return;
  }
  throw new Error("usage: messagingmcp matrix login|status|logout");
}

/** True when this file is the program being run, including through the npm bin symlink. */
function isEntryPoint(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

// Run only when executed directly, so tests can import helpers without starting the CLI.
if (isEntryPoint()) {
  main().catch((err) => {
    log(`fatal: ${(err as Error).stack ?? err}`);
    process.exit(1);
  });
}
