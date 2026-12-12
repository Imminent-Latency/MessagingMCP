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

A hub on the user's Mac that collects messages into a local SQLite store and serves them to Claude over MCP, so Claude can be a single point of contact for daily messages. v0.1 is read-only and covers iMessage, SMS and RCS from the Messages database plus anything companion devices post. Signal is excluded on purpose. All code lives in the hub folder (TypeScript, Node 22.13+, no native dependencies).

## Architecture Overview

```mermaid
flowchart TD
    Imessage[imessage-source] -->|writes| Store[message-store]
    Ingest[companion-ingest] -->|writes| Store
    Mcp[mcp-server] -->|reads| Store
    Runtime[hub-runtime] -->|starts| Imessage
    Runtime -->|starts| Ingest
    Runtime -->|starts| Mcp
    class Imessage,Store,Ingest,Mcp,Runtime internal-link;
```

## Init Progress

Current phase: **complete**

| Module | Status | Components |
|--------|--------|------------|
| hub | done | 4 |

## Features

| Feature | Note | Description | Status |
|---------|------|-------------|--------|
| message-store | [[features/message-store|Message Store]] | SQLite store with FTS5 search and cursors | active |
| imessage-source | [[features/imessage-source|iMessage Source]] | Incremental read-only sync from the Messages database | active |
| companion-ingest | [[features/companion-ingest|Companion Ingest]] | Token-protected HTTP endpoint for companion devices | active |
| mcp-server | [[features/mcp-server|MCP Server]] | Read-only MCP tools Claude calls | active |
| hub-runtime | [[features/hub-runtime|Hub Runtime]] | CLI, daemon and configuration | active |

## Cross-Cutting Knowledge

- **Concepts**: [[concepts/untrusted-message-content|Untrusted Message Content]], [[concepts/read-only-by-default|Read-Only by Default]], [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]
- **Decisions**: [[decisions/ship-read-only-first|Ship Read-Only First]], [[decisions/chose-node-builtin-sqlite|Chose Node's Built-in SQLite]], [[decisions/convert-apple-dates-in-sql|Convert Apple Dates in SQL]], [[decisions/split-daemon-and-mcp-processes|Split Daemon and MCP Processes]], [[decisions/drop-signal-at-ingest|Drop Signal at Ingest]]
- **Interfaces**: [[interfaces/companion-ingest-api|Companion Ingest API]], [[interfaces/mcp-tool-surface|MCP Tool Surface]], [[interfaces/store-schema|Store Schema]]
- **Guides**: [[guides/development|Development Guide]], [[guides/testing|Testing Guide]], [[guides/deployment|Deployment Guide]]
- **References**: [[references/readme|README]], [[references/companion-protocol|Companion Protocol]], [[references/iphone-capture|iPhone Capture]]

## Open Work
- Not yet run on a real Mac (chat.db, Contacts and Full Disk Access behaviour unverified).
- Next capture route (native iPhone app, ANCS relay or both) is undecided.
- Sending, behind draft-and-confirm, is planned but not built.

## File Registry

| Source File | Feature | Component | Key symbols |
|------------|---------|-----------|-------------|
| hub/src/store.ts | message-store | — | `Store`, `NewMessage`, `StoredMessage`, `ConversationSummary`, `MessageKind`, `contentId`, `toFtsQuery` |
| hub/src/sources/imessage.ts | imessage-source | [[components/imessage-source/chatdb-reader|chat.db Reader]] | `syncImessage`, `ImessageSyncResult`, `appleDateToUnixMs`, `networkFor`, `ChatDbRow` |
| hub/src/sources/attributed-body.ts | imessage-source | [[components/imessage-source/attributed-body-decoder|attributedBody Decoder]] | `decodeAttributedBody` |
| hub/src/sources/contacts.ts | imessage-source | [[components/imessage-source/contacts-resolver|Contacts Resolver]] | `loadContactNames`, `normaliseHandle` |
| hub/src/ingest-server.ts | companion-ingest | — | `createIngestServer`, `IngestServerOptions`, `IngestItem`, `toStoreMessages`, `isBlocked`, `parseSentAt`, `tokenMatches`, `readBody`, `send` |
| hub/src/mcp-server.ts | mcp-server | — | `createMcpServer`, `McpOptions`, `formatMessage`, `formatConversation`, `result`, `iso` |
| hub/src/cli.ts | hub-runtime | — | `main`, `makeImessageSync`, `flag`, `option` |
| hub/src/config.ts | hub-runtime | [[components/hub-runtime/configuration|Configuration]] | `dataDir`, `storePath`, `chatDbPath`, `addressBookDir`, `blocklist`, `ingestToken` |
| hub/test/fixtures.ts | imessage-source | — | `createChatDb`, `addMessage`, `FixtureMessage`, `createAddressBook`, `attributedBody`, `appleNs`, `tempDir` |
| hub/test/imessage.test.ts | imessage-source | — | — |
| hub/test/store.test.ts | message-store | — | `msg` |
| hub/test/ingest.test.ts | companion-ingest | — | `withServer`, `post` |
| hub/test/mcp.test.ts | mcp-server | — | `connect`, `payload` |
