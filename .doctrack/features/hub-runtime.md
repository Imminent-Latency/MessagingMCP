---
feature: hub-runtime
type: feature
doctrack_version: "4.0.0"
files:
  - hub/src/cli.ts
  - hub/src/config.ts
  - hub/package.json
  - hub/tsconfig.json
  - docs/launchd/com.messagingmcp.hub.plist
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
---
# Hub Runtime

## Purpose
The `messagingmcp` command and its configuration: how the other features are started, wired together and pointed at files on the Mac.

## Architecture

```mermaid
flowchart TD
    Cli[messagingmcp CLI] -->|mcp| Mcp[mcp-server]
    Cli -->|daemon| Poll[imessage-source]
    Cli -->|daemon with ingest| Ingest[companion-ingest]
    Cli -->|sync-imessage| Poll
    Cli -->|token| Config[configuration]
    class Mcp,Poll,Ingest,Config internal-link;
```

| Command | What it runs |
|---------|--------------|
| `mcp` | MCP server on stdio; optional per-read iMessage sync |
| `daemon` | chat.db polling every 5 s by default, plus the ingest endpoint when asked |
| `sync-imessage` | one incremental sync, then exit |
| `token` | prints the companion ingest token |

All logging goes to stderr because stdout carries MCP protocol traffic. Contacts are reloaded every 10 minutes; repeated chat.db errors are logged once with a Full Disk Access hint. A busy port exits with a clear message.

## Key Files
- `hub/src/cli.ts` — command dispatch, polling loop, logging
- `hub/src/config.ts` — paths, blocklist, token
- `hub/package.json`, `hub/tsconfig.json` — build and test scripts
- `docs/launchd/com.messagingmcp.hub.plist` — LaunchAgent template for the daemon

## Key Symbols
- CLI: `main` dispatches commands; `makeImessageSync` wraps the sync with Contacts reloading and de-duplicated error logging; `flag` and `option` parse arguments
- Configuration: `dataDir`, `storePath`, `chatDbPath`, `addressBookDir`, `blocklist`, `ingestToken`

## Components
- [[components/hub-runtime/configuration|Configuration]]

## Dependencies
- **Decisions**: [[decisions/split-daemon-and-mcp-processes|Split Daemon and MCP Processes]], [[decisions/chose-node-builtin-sqlite|Chose Node's Built-in SQLite]]
- **Guides**: [[guides/deployment|Deployment Guide]]
