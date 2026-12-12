---
type: interface
implementors:
  - message-store
consumers:
  - companion-ingest
  - mcp-server
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/interface
  - doctrack/status/active
  - doctrack/audience/agent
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
- Known state key: Claude's read cursor. Stores from the Mac version also hold a chat.db cursor, now unused.

## Implementors
- [[features/message-store|Message Store]]

## Consumers
- [[features/companion-ingest|Companion Ingest]] writes through `NewMessage`.
- [[features/mcp-server|MCP Server]] reads `StoredMessage` and `ConversationSummary`.

## Validation rules
- Writers must supply a stable external id ([[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]).
- Schema changes must be additive and listed in the store's added-columns list, so existing stores upgrade in place.
