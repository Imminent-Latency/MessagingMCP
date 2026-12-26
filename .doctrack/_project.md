---
project: messagingmcp
type: index
doctrack_version: "4.1.0"
monorepo: false
initialized: "2026-12-12"
last_updated: "2026-12-26"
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
aliases:
  - "MessagingMCP"
---
# MessagingMCP

A hub on a Linux VM (Proxmox, reachable only over Tailscale) that receives messages and notifications from an iPhone and reads bridged Matrix rooms. It keeps them in a local SQLite store and serves them to Claude and other MCP clients, so an agent can be a single point of contact for daily messages. It is read-only towards every messaging network. Signal is excluded on purpose. All code lives in the hub folder (TypeScript, Node 22.13+, no native dependencies).

The first version ran on a Mac and read iMessage from the Messages database. That source is parked on the `claude/mac-hub` branch ([[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]]).

## Architecture Overview

```mermaid
flowchart LR
    Phone[Shortcuts or another HTTP client] -->|POST /v1/ingest| Ingest[companion-ingest]
    App[iPhone app, pending] -.->|not compatible yet| Ingest
    Ingest -->|writes| Store[message-store]
    Synapse[Matrix homeserver] -->|/sync| Matrix[matrix-source]
    Matrix -->|writes| Store
    Claude[Claude or another MCP client] -->|/mcp or stdio| Mcp[mcp-server]
    Mcp -->|reads| Store
    Runtime[hub-runtime] -->|starts| Ingest
    Runtime -->|starts| Mcp
    Runtime -->|starts| Matrix
    class Ingest,Store,Mcp,Runtime,Matrix internal-link;
```

## Init Progress

Current phase: **complete**

| Module | Status | Components |
|--------|--------|------------|
| hub | done | 1 |

## Features

| Feature | Note | Description | Status |
|---------|------|-------------|--------|
| message-store | [[features/message-store\|Message Store]] | SQLite store with FTS5 search, cursors and additive migrations | active |
| companion-ingest | [[features/companion-ingest\|Companion Ingest]] | HTTP listener: per-device-token ingest for Shortcuts and other HTTP clients, plus the /mcp route | active |
| matrix-source | [[features/matrix-source\|Matrix Source]] | Read-only Matrix client that syncs mautrix-bridged rooms (Discord first) into the store | active |
| mcp-server | [[features/mcp-server\|MCP Server]] | Read-only MCP tools over stdio or Streamable HTTP | active |
| hub-runtime | [[features/hub-runtime\|Hub Runtime]] | CLI, configuration and systemd deployment | active |

## Cross-Cutting Knowledge

- **Concepts**: [[concepts/untrusted-message-content|Untrusted Message Content]], [[concepts/read-only-by-default|Read-Only by Default]], [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]], [[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]
- **Decisions**: [[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]], [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]], [[decisions/publish-with-tailscale-serve|Publish with Tailscale Serve]], [[decisions/ship-read-only-first|Ship Read-Only First]], [[decisions/chose-node-builtin-sqlite|Chose Node's Built-in SQLite]], [[decisions/drop-signal-at-ingest|Drop Signal at Ingest]], [[decisions/build-agent-rooms-on-matrix|Build Agent Rooms on Matrix]], [[decisions/split-daemon-and-mcp-processes|Split Daemon and MCP Processes (superseded)]], [[decisions/convert-apple-dates-in-sql|Convert Apple Dates in SQL (superseded)]]
- **Interfaces**: [[interfaces/companion-ingest-api|Companion Ingest API]], [[interfaces/mcp-tool-surface|MCP Tool Surface]], [[interfaces/store-schema|Store Schema]]
- **Guides**: [[guides/development|Development Guide]], [[guides/testing|Testing Guide]], [[guides/deployment|Deployment Guide]]
- **References**: [[references/readme|README]], [[references/companion-protocol|Companion Protocol]], [[references/iphone-capture|iPhone Capture]], [[references/vm-setup|VM Setup]], [[references/sending-design|Sending Design]], [[references/bridges-plan|Bridges Plan]], [[references/notification-capture|Notification Capture]]

## Open Work
- **VM update.** The hub was deployed to a Debian 13 VM on 14 December 2026 at commit df52467, from the `claude/vm-hub` branch. That version has no Matrix source. The update steps are in `docs/vm-setup.md`.
- **Matrix source.** It is tested against a fake homeserver only. No homeserver or bridge setup is recorded here ([[references/bridges-plan|Bridges Plan]]).
- **iPhone app contract.** The IosMessagingHub skeleton calls the MCP tools `ingest_message`, `list_pending_drafts`, `resolve_draft` and `register_device`. The hub has none of them, so the app cannot post until it uses [[interfaces/companion-ingest-api|Companion Ingest API]].
- **Sending.** Drafts that the user approves are designed, not built ([[references/sending-design|Sending Design]]).
- **Notification sorting.** Tagging, classifying and expiring notifications is designed, not built ([[references/notification-capture|Notification Capture]]).
- **Agent rooms.** Built in the separate AgentRooms repository. A first version exists and is not deployed. No code for them belongs here ([[decisions/build-agent-rooms-on-matrix|Build Agent Rooms on Matrix]]).
- **claude.ai and mobile access.** Out of scope for now: no Funnel or OAuth until message collection is proven. The hub may later move off the home network, for example to Fly.

## File Registry

| Source File | Feature | Component | Key symbols |
|------------|---------|-----------|-------------|
| hub/src/store.ts | message-store | — | `Store`, `latestSentAt`, `NewMessage`, `StoredMessage`, `ConversationSummary`, `MessageKind`, `contentId`, `toFtsQuery`, `ADDED_COLUMNS`, `MESSAGE_COLUMNS`, `SCHEMA` |
| hub/src/hub-server.ts | companion-ingest | — | `createHubServer`, `HubServerOptions`, `IngestItem`, `IngestBody`, `toStoreMessages`, `isBlocked`, `parseSentAt`, `tokenMatches`, `ingestDevice`, `handleIngest`, `handleMcp`, `readJson`, `readBody`, `send` |
| hub/src/matrix.ts | matrix-source | — | `MatrixClient`, `MatrixSource`, `MatrixSourceOptions`, `MatrixSession`, `MatrixError`, `isAuthError`, `normaliseHomeserver`, `bridgeInfo`, `BridgeInfo`, `PROTOCOL_NETWORKS`, `messageBody`, `stripReplyFallback`, `syncFilter`, `SyncStats`, `DEVICE_DISPLAY_NAME` |
| hub/src/mcp-server.ts | mcp-server | — | `createMcpServer`, `McpOptions`, `formatMessage`, `formatConversation`, `result`, `iso`, `UNTRUSTED_NOTE`, `READ_CURSOR` |
| hub/src/cli.ts | hub-runtime | — | `main`, `isTailscaleAddress`, `isLoopback`, `isEntryPoint`, `flag`, `option`, `log`, `HELP`, `startMatrix`, `matrixCommand`, `readSecret` |
| hub/src/config.ts | hub-runtime | [[components/hub-runtime/configuration\|Configuration]] | `dataDir`, `storePath`, `blocklist`, `newToken`, `mcpToken`, `ingestToken`, `ingestTokens`, `rotateIngestToken`, `revokeIngestToken`, `isValidDeviceName`, `ingestTokenDir`, `deviceTokenPath`, `DEVICE_NAME`, `matrixSessionPath`, `readMatrixSession`, `writeMatrixSession`, `deleteMatrixSession`, `matrixSettings`, `MatrixSettings` |
| hub/test/helpers.ts | — | — | `tempDir` |
| hub/test/store.test.ts | message-store | — | `msg` |
| hub/test/hub-server.test.ts | companion-ingest | — | `withServer`, `post`, `mcpClient` |
| hub/test/matrix.test.ts | matrix-source | — | `fakeHomeserver`, `source`, `rows`, `bridgeState`, `member`, `text` |
| docs/matrix-source.md | matrix-source | — | — |
| hub/test/mcp.test.ts | mcp-server | — | `connect`, `payload` |
| hub/test/config.test.ts | hub-runtime | [[components/hub-runtime/configuration\|Configuration]] | — |
| deploy/systemd/messagingmcp.service | hub-runtime | — | — |
