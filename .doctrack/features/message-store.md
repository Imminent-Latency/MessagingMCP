---
feature: message-store
type: feature
doctrack_version: "4.1.0"
files:
  - hub/src/store.ts
  - hub/test/store.test.ts
  - hub/test/helpers.ts
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
aliases:
  - "Message Store"
summary: "One local SQLite database that holds every message and notification, with full-text search and a key/value table for cursors and Matrix room facts."
---
# Message Store

## Purpose
One local SQLite database on the VM that holds every message and notification the hub has received, normalised across apps, with full-text search and a small key/value table for cursors.

## Architecture

```mermaid
flowchart LR
    Ingest[companion-ingest] -->|insertMany| Store[message-store]
    Matrix[matrix-source] -->|insertMany, setState| Store
    Store -->|queries| Mcp[mcp-server]
    class Ingest,Matrix,Store,Mcp internal-link;
```

- `messages` table, unique on source plus external id, so re-inserting is a no-op ([[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]). Each ingested row records the `device` that forwarded it; Matrix rows have none.
- `messages_fts` is an external-content FTS5 table kept in step by insert and delete triggers.
- `state` holds the shared read cursor, the Matrix sync position and one entry per Matrix room.
- `normaliseNetwork` lower-cases network filters, because networks are stored lower-cased.
- WAL mode and a 5-second busy timeout let the HTTP listener and a stdio MCP process share the file.
- Additive migrations: `ADDED_COLUMNS` lists columns introduced after the first release; `migrate`, called by the constructor, adds any that an older store lacks, so stores from the Mac version open unchanged.

## Key Files
- `hub/src/store.ts` — `SCHEMA`, `MESSAGE_COLUMNS`, `ADDED_COLUMNS` and the `Store` class
- `hub/test/store.test.ts` — dedup, search hardening, cursors, upgrading an old store (rows built with `msg`)
- `hub/test/helpers.ts` — `tempDir` for throwaway stores

## Key Symbols
- `Store` with `insertMany`, `newMessages`, `countNewMessages`, `recentConversations`, `conversation`, `search`, `sourceSummary`, `getState`, `setState`, `maxId`, `latestSentAt`
- `NewMessage`, `StoredMessage`, `ConversationSummary`, `MessageKind`
- `contentId` in `hub/src/store.ts` derives stable ids for items without one
- `toFtsQuery` in `hub/src/store.ts` turns free text into quoted prefix terms so FTS syntax cannot be injected or break the query

## Dependencies
- **Concepts**: [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]], [[concepts/untrusted-message-content|Untrusted Message Content]]
- **Decisions**: [[decisions/chose-node-builtin-sqlite|Chose Node's Built-in SQLite]]
- **Interfaces**: [[interfaces/store-schema|Store Schema]]
