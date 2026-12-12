#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Store } from "./store.js";
import { createMcpServer } from "./mcp-server.js";
import { createIngestServer } from "./ingest-server.js";
import { syncImessage } from "./sources/imessage.js";
import { loadContactNames } from "./sources/contacts.js";
import { addressBookDir, blocklist, chatDbPath, ingestToken, storePath } from "./config.js";

const HELP = `messagingmcp <command> [options]

Commands
  mcp                  Run the MCP server on stdio (what Claude Desktop or Claude Code launches).
                         --sync-imessage   also pull new iMessages before each read (needs Full Disk Access)
  daemon               Keep the store up to date: poll chat.db and, if enabled, serve the companion endpoint.
                         --no-imessage     do not read chat.db
                         --ingest          serve the companion ingest endpoint
                         --host <addr>     address to bind the endpoint (default 127.0.0.1)
                         --port <n>        port (default 8765)
                         --interval <s>    chat.db poll interval in seconds (default 5)
  sync-imessage        Pull new iMessages once and exit.
  token                Print the companion ingest token (created on first use).
`;

// Everything except MCP protocol traffic goes to stderr, because stdout carries the protocol.
const log = (line: string) => process.stderr.write(`[${new Date().toISOString()}] ${line}\n`);

function flag(args: string[], name: string): boolean {
  return args.includes(name);
}

function option(args: string[], name: string, fallback: string): string {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
}

function makeImessageSync(store: Store) {
  let contacts = loadContactNames(addressBookDir());
  let contactsLoadedAt = Date.now();
  let lastError = "";
  return () => {
    if (Date.now() - contactsLoadedAt > 10 * 60_000) {
      contacts = loadContactNames(addressBookDir());
      contactsLoadedAt = Date.now();
    }
    try {
      const r = syncImessage(store, chatDbPath(), { contacts });
      if (r.inserted) log(`imessage: ${r.inserted} new message(s)`);
      lastError = "";
    } catch (err) {
      const msg = (err as Error).message;
      if (msg !== lastError) {
        log(
          `imessage: cannot read ${chatDbPath()}: ${msg}. ` +
            "Grant Full Disk Access to the app that runs the hub (System Settings > Privacy & Security).",
        );
        lastError = msg;
      }
    }
  };
}

async function main(): Promise<void> {
  const [command, ...args] = process.argv.slice(2);
  switch (command) {
    case "mcp": {
      const store = new Store(storePath());
      const beforeRead = flag(args, "--sync-imessage") ? makeImessageSync(store) : undefined;
      const server = createMcpServer({ store, beforeRead });
      await server.connect(new StdioServerTransport());
      log(`mcp: serving ${storePath()} on stdio`);
      return;
    }
    case "daemon": {
      const store = new Store(storePath());
      if (!flag(args, "--no-imessage")) {
        const sync = makeImessageSync(store);
        const interval = Math.max(1, Number(option(args, "--interval", "5"))) * 1000;
        sync();
        setInterval(sync, interval);
        log(`daemon: polling ${chatDbPath()} every ${interval / 1000}s`);
      }
      if (flag(args, "--ingest")) {
        const host = option(args, "--host", "127.0.0.1");
        const port = Number(option(args, "--port", "8765"));
        const server = createIngestServer({ store, token: ingestToken(), blocklist: blocklist(), log });
        server.on("error", (err: NodeJS.ErrnoException) => {
          log(
            err.code === "EADDRINUSE"
              ? `daemon: port ${port} on ${host} is already in use (is another hub running?). Pick one with --port.`
              : `daemon: companion endpoint failed: ${err.message}`,
          );
          process.exit(1);
        });
        server.listen(port, host, () => log(`daemon: companion endpoint on http://${host}:${port}/v1/ingest`));
        if (host !== "127.0.0.1" && host !== "localhost" && host !== "::1") {
          log(
            "daemon: warning: the endpoint is plain HTTP. Bind it to a Tailscale address or put it behind " +
              "TLS so message content is not readable on your network.",
          );
        }
      }
      return;
    }
    case "sync-imessage": {
      const store = new Store(storePath());
      const r = syncImessage(store, chatDbPath(), { contacts: loadContactNames(addressBookDir()) });
      log(`imessage: scanned ${r.scanned}, inserted ${r.inserted}, cursor at ROWID ${r.lastRowId}`);
      store.close();
      return;
    }
    case "token": {
      process.stdout.write(ingestToken() + "\n");
      return;
    }
    default:
      process.stdout.write(HELP);
      process.exitCode = command && command !== "help" && command !== "--help" ? 1 : 0;
  }
}

main().catch((err) => {
  log(`fatal: ${(err as Error).stack ?? err}`);
  process.exit(1);
});
