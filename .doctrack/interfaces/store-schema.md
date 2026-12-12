---
type: interface
implementors:
  - message-store
consumers:
  - imessage-source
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
    }
    STATE {
        text key PK
        text value
    }
```

- Unique on source and external id; times are Unix milliseconds.
- `messages_fts` indexes body, sender name and chat name.
- Known state keys: the chat.db ROWID cursor and Claude's read cursor.

## Implementors
- [[features/message-store|Message Store]]

## Consumers
- [[features/imessage-source|iMessage Source]] and [[features/companion-ingest|Companion Ingest]] write through `NewMessage`.
- [[features/mcp-server|MCP Server]] reads `StoredMessage` and `ConversationSummary`.

## Validation rules
- Writers must supply a stable external id ([[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]).
- Schema changes must stay additive or ship a migration; existing stores on users' Macs are not rebuilt.
