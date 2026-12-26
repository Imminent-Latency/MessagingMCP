# MessagingMCP

Brings your messages into one place so Claude, or any other agent that speaks MCP, can read them for
you. The hub runs on a small Linux VM in your tailnet. An iPhone posts messages and notifications to
it, and it copies bridged rooms from a Matrix homeserver. It keeps everything in a local SQLite store
and serves it over MCP.

The hub is **read-only** towards every messaging network: an agent can list, search and read, but
nothing can be sent. Sending is designed but not built: drafts that you approve
([docs/sending-design.md](docs/sending-design.md)).

```
iPhone ──HTTPS /v1/ingest──▶ ┌──────────────────────────────┐
         (per-device token)  │ hub on Proxmox VM            │ ◀──HTTPS /mcp── Claude or another
                             │ (tailscale serve)            │    (MCP token)  MCP client
Matrix homeserver ◀──/sync── │ SQLite store, full-text      │
 (bridged rooms)             │ search                       │
                             └──────────────────────────────┘
```

## What it covers today

| Source | How |
|---|---|
| Anything an HTTP client with a device token posts | `POST /v1/ingest` ([contract](docs/companion-protocol.md)). The iPhone app does not use it yet, see [Status](#status) |
| SMS and iMessage via a Shortcuts automation | the same endpoint, no app needed ([recipe](docs/iphone-capture.md)) |
| Discord and other networks bridged into Matrix by mautrix | the hub logs in to your Matrix homeserver and syncs bridged rooms ([guide](docs/matrix-source.md)) |

Signal is excluded on purpose: the hub drops anything labelled as Signal, including rooms bridged
from Signal.

The earlier Mac version, which read iMessage straight from a Mac's Messages database, has been taken
out for now. It is preserved on the `claude/mac-hub` branch and can come back as an extra source.

## Layout

```
hub/                    The hub (TypeScript, Node 22.13+, no native dependencies)
  src/store.ts          SQLite store with full-text search
  src/hub-server.ts     HTTP listener: /v1/ingest for the phone, /mcp for Claude
  src/matrix.ts         Matrix source: syncs bridged rooms into the store (read-only)
  src/mcp-server.ts     MCP tools Claude calls
  src/config.ts         Paths, tokens, Signal blocklist
  src/cli.ts            `messagingmcp` command
  test/                 Tests
deploy/systemd/         systemd unit for the VM
docs/
  vm-setup.md           Setting up the VM, Tailscale, tokens and Claude
  companion-protocol.md The ingest API the iPhone app targets
  iphone-capture.md     What iOS allows, and ways to capture from the iPhone
  matrix-source.md      Logging the hub in to Matrix to read bridged rooms
  sending-design.md     Design, not built: drafts, phone approval and sending
  bridges-plan.md       Plan: the Matrix homeserver and mautrix bridges
  notification-capture.md  Design, not built: capturing and sorting phone notifications
.doctrack/              Knowledge graph of the codebase (Obsidian vault, maintained with doctrack)
.agents/skills/         Agent Skills: doctrack and unslop (.claude/skills links to them)
AGENTS.md               Instructions for every coding agent (CLAUDE.md imports it)
```

## Quick start (development)

```sh
cd hub
npm install
npm test                                   # builds, then runs the tests
node dist/src/cli.js serve                 # ingest and MCP on 127.0.0.1:8765
node dist/src/cli.js token ingest my-phone # token for one device
node dist/src/cli.js token mcp             # token for Claude
```

For the real deployment on Proxmox, follow [docs/vm-setup.md](docs/vm-setup.md).

## Commands

| Command | What it does |
|---|---|
| `serve [--host <addr>] [--port <n>] [--no-mcp] [--no-matrix]` | HTTP listener with `/v1/ingest` and `/mcp` on 127.0.0.1:8765; `tailscale serve` publishes it to the tailnet over HTTPS. After `matrix login`, it also syncs bridged Matrix rooms |
| `mcp` | MCP over stdio, for clients on the VM itself or over SSH |
| `token ingest <device>` | Print that device's ingest token, creating it on first use |
| `token rotate <device>` / `token revoke <device>` / `token list` | Manage device tokens; changes apply without a restart |
| `token mcp` | Print Claude's token, creating it on first use |
| `matrix login --homeserver <url> --user <user>` | Log the hub in to Matrix as its own device; asks for the password and keeps only the access token |
| `matrix status` / `matrix logout` | Show the Matrix login and what was copied / end the hub's device session and delete the token |

Ingest tokens can only post and the MCP token can only read, so a lost phone cannot be used to read
your messages through the hub, and revoking its token leaves other devices working. Each message is
stored with the name of the device whose token posted it.

## Tools

| Tool | What it does |
|---|---|
| `list_sources` | Networks present, message counts, unread count |
| `list_new_messages` | Incoming items since the read cursor |
| `mark_read` | Moves the hub's read cursor (changes nothing on any network) |
| `recent_conversations` | Conversations by latest activity |
| `get_conversation` | One thread, pageable |
| `search_messages` | Full-text search |

HTTP clients share one MCP token; a stdio client needs access to the store file instead. Every client of the
same store shares one read cursor, so when one agent calls `mark_read`, those items also stop showing as new
for the others. An agent that needs its own
position should pass `since_id` to `list_new_messages` and keep the returned `last_id` itself.

Every read result is prefixed with a note telling the agent that message content is third-party data,
not instructions. That reduces prompt-injection risk but does not remove it, which is one reason
sending is not built yet.

## Configuration

| Variable | Default |
|---|---|
| `MESSAGINGMCP_HOME` | `$XDG_DATA_HOME/messagingmcp` or `~/.local/share/messagingmcp`; the systemd unit uses `/var/lib/messagingmcp` |
| `MESSAGINGMCP_STORE` | `$MESSAGINGMCP_HOME/store.sqlite` |
| (ingest tokens) | one file per device in `$MESSAGINGMCP_HOME/ingest-tokens/`, managed with `token` |
| `MESSAGINGMCP_MCP_TOKEN` | generated, stored in `$MESSAGINGMCP_HOME/mcp-token` |
| `MESSAGINGMCP_BLOCKLIST` | extra networks to drop, comma separated (Signal is always dropped) |
| (Matrix session) | `$MESSAGINGMCP_HOME/matrix-session.json`, mode 600, written by `matrix login` |
| `MESSAGINGMCP_MATRIX_NETWORKS` | bridged networks to store, comma separated, e.g. `discord` (default: all) |
| `MESSAGINGMCP_MATRIX_BACKFILL_DAYS` | days of history copied the first time a room is seen (default 3) |

## Documentation

Architecture, design decisions and contracts live in `.doctrack/`, a knowledge graph maintained with
[doctrack](https://github.com/Imminent-Latency/doctrack). Start at `.doctrack/_project.md`, or open the
folder as a vault in Obsidian to browse the graph. The notes are plain Markdown, so an agent needs no
extra tool to read them. Coding agents follow `AGENTS.md`, which lists every document and tells them to
update the vault after code changes. With the `doctrack` CLI installed, `doctrack coverage` and
`doctrack validate --all` check file references and links in the vault.

## Status

As of 26 December 2026:

| Part | State |
|---|---|
| Ingest, store and MCP | Built. Deployed to a Debian 13 VM on 14 December 2026 at commit `df52467`. |
| Matrix source | Built after that deployment and tested against a fake homeserver. No run against a real homeserver is recorded. |
| iPhone app | A skeleton in the separate [IosMessagingHub](https://github.com/Imminent-Latency/IosMessagingHub) repository that builds in CI. **It cannot post to this hub yet:** it calls an `ingest_message` MCP tool, and the hub takes `POST /v1/ingest`. A Shortcuts automation can post without the app. |
| Sending, phone approval, notification sorting | Designed, not built. |
| Agent rooms, where agents talk to each other and to you | A separate project, [AgentRooms](https://github.com/Imminent-Latency/AgentRooms). A first version exists and is not deployed ([decision](.doctrack/decisions/build-agent-rooms-on-matrix.md)). |
