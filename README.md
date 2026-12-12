# MessagingMCP

Brings your messages into one place so Claude can read them for you. The hub runs on a small Linux VM
in your tailnet: the IosMessagingHub iPhone app forwards messages and notifications to it, it keeps
them in a local SQLite store, and Claude reads them over MCP.

The hub is **read-only** towards every messaging network: Claude can list, search and read, but
nothing can be sent. Sending will come later, as drafts that you confirm.

```
iPhone app ──POST /v1/ingest──▶ hub on Proxmox VM (Tailscale only) ◀──MCP── Claude
             (ingest token)      SQLite store, full-text search       (MCP token)
```

## What it covers today

| Source | How |
|---|---|
| Anything the iPhone app forwards | `POST /v1/ingest` ([contract](docs/companion-protocol.md)) |
| SMS and iMessage via a Shortcuts automation | the same endpoint, no app needed ([recipe](docs/iphone-capture.md)) |

Signal is excluded on purpose: the hub drops anything labelled as Signal.

The earlier Mac version, which read iMessage straight from a Mac's Messages database, has been taken
out for now. It is preserved on the `claude/mac-hub` branch and can come back as an extra source.

## Layout

```
hub/                    The hub (TypeScript, Node 22.13+, no native dependencies)
  src/store.ts          SQLite store with full-text search
  src/hub-server.ts     HTTP listener: /v1/ingest for the phone, /mcp for Claude
  src/mcp-server.ts     MCP tools Claude calls
  src/config.ts         Paths, tokens, Signal blocklist
  src/cli.ts            `messagingmcp` command
  test/                 Tests
deploy/systemd/         systemd unit for the VM
docs/
  vm-setup.md           Setting up the VM, Tailscale, tokens and Claude
  companion-protocol.md The ingest API the iPhone app targets
  iphone-capture.md     What iOS allows, and ways to capture from the iPhone
.doctrack/              Knowledge graph of the codebase (Obsidian vault, maintained with doctrack)
.agents/skills/         doctrack Agent Skill
AGENTS.md               Instructions for coding agents (CLAUDE.md points here)
```

## Quick start (development)

```sh
cd hub
npm install
npm test                                   # builds, then runs the tests
node dist/src/cli.js serve                 # ingest and MCP on 127.0.0.1:8765
node dist/src/cli.js token ingest          # token for the phone
node dist/src/cli.js token mcp             # token for Claude
```

For the real deployment on Proxmox, follow [docs/vm-setup.md](docs/vm-setup.md).

## Commands

| Command | What it does |
|---|---|
| `serve [--host <addr>] [--port <n>] [--no-mcp]` | HTTP listener with `/v1/ingest` and `/mcp`. Bind it to the VM's Tailscale IP. |
| `mcp` | MCP over stdio, for clients on the VM itself or over SSH |
| `token ingest` / `token mcp` | Print a token, creating it on first use |

The ingest token can only post and the MCP token can only read, so a lost phone cannot be used to read
your messages through the hub.

## Tools

| Tool | What it does |
|---|---|
| `list_sources` | Networks present, message counts, unread count |
| `list_new_messages` | Incoming items since the read cursor |
| `mark_read` | Moves the hub's read cursor (changes nothing on any network) |
| `recent_conversations` | Conversations by latest activity |
| `get_conversation` | One thread, pageable |
| `search_messages` | Full-text search |

Every result is prefixed with a note telling Claude that message content is third-party data, not
instructions. That reduces prompt-injection risk but does not remove it, which is one reason sending
is not built yet.

## Configuration

| Variable | Default |
|---|---|
| `MESSAGINGMCP_HOME` | `$XDG_DATA_HOME/messagingmcp` or `~/.local/share/messagingmcp`; the systemd unit uses `/var/lib/messagingmcp` |
| `MESSAGINGMCP_STORE` | `$MESSAGINGMCP_HOME/store.sqlite` |
| `MESSAGINGMCP_INGEST_TOKEN` | generated, stored in `$MESSAGINGMCP_HOME/ingest-token` |
| `MESSAGINGMCP_MCP_TOKEN` | generated, stored in `$MESSAGINGMCP_HOME/mcp-token` |
| `MESSAGINGMCP_BLOCKLIST` | extra networks to drop, comma separated (Signal is always dropped) |

## Documentation

Architecture, design decisions and contracts live in `.doctrack/`, a knowledge graph maintained with
[doctrack](https://github.com/liamstar97/doctrack). Start at `.doctrack/_project.md`, or open the
folder as a vault in Obsidian to browse the graph. Coding agents follow `AGENTS.md`, which tells them
to update the vault after code changes. With the `doctrack` CLI installed, `doctrack coverage` and
`doctrack validate --all` check that the docs still match the code.

## Status

Tested on Linux, including MCP over HTTP end to end. Not yet deployed on the Proxmox VM, and the
iPhone app does not exist yet.
