---
type: interface
implementors:
  - "[[features/message-store]]"
consumers:
  - "[[features/companion-ingest]]"
  - "[[features/matrix-source]]"
  - "[[features/mcp-server]]"
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/interface
  - doctrack/status/active
  - doctrack/audience/agent
aliases:
  - "Interface: Store Schema"
summary: "The messages and state tables, the known state keys, and the rules for writers and schema changes."
---
# Interface: Store Schema

## Contract

```mermaid
erDiagram
    MESSAGES {
        int id PK
        text source
        text network
        text external_id
        text chat_id
        text chat_name
        text sender
        text sender_name
        int is_from_me
        text body
        text kind
        int sent_at
        int ingested_at
        text device
    }
    STATE {
        text key PK
        text value
    }
```

- Unique on source and external id; times are Unix milliseconds.
- `messages_fts` indexes body, sender name and chat name.
- Sources: `companion` (ingest) and `matrix` (bridged rooms; external id is the Matrix event id, chat id the room id).
- Known state keys: `claude.read_cursor`, which all MCP clients share; `matrix.next_batch` (the Matrix sync position) and one `matrix.room:<room id>` per room (JSON: network or null, bridge bot, name). Stores from the Mac version also hold a chat.db cursor, now unused.
- `latestSentAt(source, chatId)` gives the newest stored time in one conversation, used to close Matrix gaps.

## Implementors
- [[features/message-store|Message Store]]

## Consumers
- [[features/companion-ingest|Companion Ingest]] and [[features/matrix-source|Matrix Source]] write through `NewMessage`.
- [[features/mcp-server|MCP Server]] reads `StoredMessage` and `ConversationSummary`.

## Validation rules
- Writers must supply a stable external id ([[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]).
- Schema changes must be additive and listed in the store's added-columns list, so existing stores upgrade in place.
