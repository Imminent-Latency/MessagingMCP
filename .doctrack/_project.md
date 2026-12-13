---
project: messagingmcp
type: index
doctrack_version: "4.0.0"
monorepo: false
initialized: "2026-12-12"
last_updated: "2026-12-12"
files:
  - AGENTS.md
  - CLAUDE.md
  - README.md
  - .gitignore
  - hub/package.json
  - hub/tsconfig.json
tags:
  - doctrack/type/index
  - doctrack/status/active
  - doctrack/audience/agent
---
# MessagingMCP

A hub on a Linux VM (Proxmox, reachable only over Tailscale) that receives messages and notifications from the IosMessagingHub iPhone app, keeps them in a local SQLite store and serves them to Claude over MCP, so Claude can be a single point of contact for daily messages. It is read-only towards every messaging network. Signal is excluded on purpose. All code lives in the hub folder (TypeScript, Node 22.13+, no native dependencies).

The first version ran on a Mac and read iMessage from the Messages database. That source is parked on the `claude/mac-hub` branch ([[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]]).

## Architecture Overview

```mermaid
flowchart LR
    Phone[iPhone app] -->|POST /v1/ingest| Ingest[companion-ingest]
    Ingest -->|writes| Store[message-store]
    Claude[Claude] -->|/mcp or stdio| Mcp[mcp-server]
    Mcp -->|reads| Store
    Runtime[hub-runtime] -->|starts| Ingest
    Runtime -->|starts| Mcp
    class Ingest,Store,Mcp,Runtime internal-link;
```

## Init Progress

Current phase: **complete**

| Module | Status | Components |
|--------|--------|------------|
| hub | done | 1 |

## Features

| Feature | Note | Description | Status |
|---------|------|-------------|--------|
| message-store | [[features/message-store|Message Store]] | SQLite store with FTS5 search, cursors and additive migrations | active |
| companion-ingest | [[features/companion-ingest|Companion Ingest]] | HTTP listener: per-device-token ingest for the iPhone app, plus the /mcp route | active |
| mcp-server | [[features/mcp-server|MCP Server]] | Read-only MCP tools over stdio or Streamable HTTP | active |
| hub-runtime | [[features/hub-runtime|Hub Runtime]] | CLI, configuration and systemd deployment | active |

## Cross-Cutting Knowledge

- **Concepts**: [[concepts/untrusted-message-content|Untrusted Message Content]], [[concepts/read-only-by-default|Read-Only by Default]], [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]], [[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]
- **Decisions**: [[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]], [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]], [[decisions/publish-with-tailscale-serve|Publish with Tailscale Serve]], [[decisions/ship-read-only-first|Ship Read-Only First]], [[decisions/chose-node-builtin-sqlite|Chose Node's Built-in SQLite]], [[decisions/drop-signal-at-ingest|Drop Signal at Ingest]], [[decisions/split-daemon-and-mcp-processes|Split Daemon and MCP Processes (superseded)]], [[decisions/convert-apple-dates-in-sql|Convert Apple Dates in SQL (superseded)]]
- **Interfaces**: [[interfaces/companion-ingest-api|Companion Ingest API]], [[interfaces/mcp-tool-surface|MCP Tool Surface]], [[interfaces/store-schema|Store Schema]]
- **Guides**: [[guides/development|Development Guide]], [[guides/testing|Testing Guide]], [[guides/deployment|Deployment Guide]]
- **References**: [[references/readme|README]], [[references/companion-protocol|Companion Protocol]], [[references/iphone-capture|iPhone Capture]], [[references/vm-setup|VM Setup]], [[references/sending-design|Sending Design]], [[references/bridges-plan|Bridges Plan]], [[references/notification-capture|Notification Capture]]

## Open Work
- Watch only: support the Personal Agent Protocol (Sierra's "Poppy", poppy.json) if it becomes a standard; nothing to build yet (see README).
- Capturing every phone notification is designed but not built: iOS 27 Shortcuts automation plus an ANCS relay, tagging, classification and agent read tools ([[references/notification-capture|Notification Capture]]).
- Not yet deployed on the Proxmox VM; the iPhone app does not exist yet.
- claude.ai and mobile access is out of scope for now: no Funnel or OAuth until message collection is proven. The hub may later move off the home network (for example to Fly).
- Two-way messaging is designed but not built: drafts approved per message in the iPhone app, then sent by the phone route or the hub route through self-hosted mautrix bridges ([[references/sending-design|Sending Design]], [[references/bridges-plan|Bridges Plan]]).

## File Registry

| Source File | Feature | Component | Key symbols |
|------------|---------|-----------|-------------|
| hub/src/store.ts | message-store | — | `Store`, `NewMessage`, `StoredMessage`, `ConversationSummary`, `MessageKind`, `contentId`, `toFtsQuery`, `ADDED_COLUMNS`, `MESSAGE_COLUMNS`, `SCHEMA` |
| hub/src/hub-server.ts | companion-ingest | — | `createHubServer`, `HubServerOptions`, `IngestItem`, `IngestBody`, `toStoreMessages`, `isBlocked`, `parseSentAt`, `tokenMatches`, `ingestDevice`, `handleIngest`, `handleMcp`, `readJson`, `readBody`, `send` |
| hub/src/mcp-server.ts | mcp-server | — | `createMcpServer`, `McpOptions`, `formatMessage`, `formatConversation`, `result`, `iso`, `UNTRUSTED_NOTE`, `READ_CURSOR` |
| hub/src/cli.ts | hub-runtime | — | `main`, `isTailscaleAddress`, `isLoopback`, `isEntryPoint`, `flag`, `option`, `log`, `HELP` |
| hub/src/config.ts | hub-runtime | [[components/hub-runtime/configuration|Configuration]] | `dataDir`, `storePath`, `blocklist`, `newToken`, `mcpToken`, `ingestToken`, `ingestTokens`, `rotateIngestToken`, `revokeIngestToken`, `isValidDeviceName`, `ingestTokenDir`, `deviceTokenPath`, `DEVICE_NAME` |
| hub/test/helpers.ts | — | — | `tempDir` |
| hub/test/store.test.ts | message-store | — | `msg` |
| hub/test/hub-server.test.ts | companion-ingest | — | `withServer`, `post`, `mcpClient` |
| hub/test/mcp.test.ts | mcp-server | — | `connect`, `payload` |
| hub/test/config.test.ts | hub-runtime | [[components/hub-runtime/configuration|Configuration]] | — |
| deploy/systemd/messagingmcp.service | hub-runtime | — | — |
