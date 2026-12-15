---
feature: message-store
type: feature
doctrack_version: "4.0.0"
files:
  - hub/src/store.ts
  - hub/test/store.test.ts
  - hub/test/helpers.ts
last_updated: "2026-12-15"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
---
# Message Store

## Purpose
One local SQLite database on the VM that holds every message and notification the hub has received, normalised across apps, with full-text search and a small key/value table for cursors.

## Architecture

```mermaid
flowchart LR
    Ingest[companion-ingest] -->|insertMany| Store[message-store]
    Store -->|queries| Mcp[mcp-server]
    class Ingest,Store,Mcp internal-link;
```

- `messages` table, unique on source plus external id, so re-inserting is a no-op ([[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]). Each row records the `device` that forwarded it.
- `messages_fts` is an external-content FTS5 table kept in step by insert and delete triggers.
- `state` holds cursors, today Claude's read cursor.
- WAL mode and a 5-second busy timeout let the HTTP listener and a stdio MCP process share the file.
- Additive migrations: `ADDED_COLUMNS` lists columns introduced after the first release; the constructor adds any that an older store lacks, so stores from the Mac version open unchanged.

## Key Files
- `hub/src/store.ts` — `SCHEMA`, `MESSAGE_COLUMNS`, `ADDED_COLUMNS` and the `Store` class
- `hub/test/store.test.ts` — dedup, search hardening, cursors, upgrading an old store (rows built with `msg`)
- `hub/test/helpers.ts` — `tempDir` for throwaway stores

## Key Symbols
- `Store` with `insertMany`, `newMessages`, `countNewMessages`, `recentConversations`, `conversation`, `search`, `sourceSummary`, `getState`, `setState`, `maxId`, `latestSentAt`
- `NewMessage`, `StoredMessage`, `ConversationSummary`, `MessageKind`
- `contentId` derives stable ids for items without one
- `toFtsQuery` turns free text into quoted prefix terms so FTS syntax cannot be injected or break the query

## Dependencies
- **Concepts**: [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]], [[concepts/untrusted-message-content|Untrusted Message Content]]
- **Decisions**: [[decisions/chose-node-builtin-sqlite|Chose Node's Built-in SQLite]]
- **Interfaces**: [[interfaces/store-schema|Store Schema]]
