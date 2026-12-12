---
feature: message-store
type: feature
doctrack_version: "4.0.0"
files:
  - hub/src/store.ts
  - hub/test/store.test.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
---
# Message Store

## Purpose
One local SQLite database that holds every message and notification the hub knows about, normalised across networks, with full-text search and a small key/value table for cursors. Every other feature either writes into it or reads from it.

## Architecture

```mermaid
flowchart LR
    Imessage[imessage-source] -->|insertMany| Store[message-store]
    Ingest[companion-ingest] -->|insertMany| Store
    Store -->|queries| Mcp[mcp-server]
    class Imessage,Ingest,Store,Mcp internal-link;
```

- `messages` table, unique on source plus external id, so re-inserting is a no-op ([[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]).
- `messages_fts` is an external-content FTS5 table kept in step by insert and delete triggers.
- `state` holds cursors such as the chat.db position and Claude's read cursor.
- WAL journal mode and a 5-second busy timeout let the daemon write while the MCP process reads.

## Key Files
- `hub/src/store.ts` — schema, the `Store` class and query helpers
- `hub/test/store.test.ts` — dedup, search hardening, cursor behaviour (builds rows with `msg`)

## Key Symbols
- `Store` with `insertMany`, `newMessages`, `countNewMessages`, `recentConversations`, `conversation`, `search`, `sourceSummary`, `getState`, `setState`, `maxId`
- `NewMessage`, `StoredMessage`, `ConversationSummary`, `MessageKind`
- `contentId` derives stable ids for items without one
- `toFtsQuery` turns free text into quoted prefix terms so FTS syntax cannot be injected or break the query

## Dependencies
- **Concepts**: [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]], [[concepts/untrusted-message-content|Untrusted Message Content]]
- **Decisions**: [[decisions/chose-node-builtin-sqlite|Chose Node's Built-in SQLite]]
- **Interfaces**: [[interfaces/store-schema|Store Schema]]
