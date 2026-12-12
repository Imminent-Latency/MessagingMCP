---
type: interface
implementors:
  - companion-ingest
consumers:
  - companion devices
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/interface
  - doctrack/status/active
  - doctrack/audience/agent
---
# Interface: Companion Ingest API

## Contract

```mermaid
classDiagram
    class IngestItem {
        +string network
        +string kind
        +string external_id
        +string chat_id
        +string chat_name
        +string sender
        +string sender_name
        +string body
        +string sent_at
        +string device
    }
    class IngestResponse {
        +int accepted
        +int duplicates
        +int blocked
    }
```

- `GET /v1/health` returns ok with no auth.
- `POST /v1/ingest` takes one item or an items array (1 to 200) with a bearer token.
- Only `network` is required (1 to 128 chars, stored lower-cased). `kind` is message (default) or notification. `body` is at most 20,000 chars. `sent_at` accepts ISO 8601 or Unix seconds or milliseconds and defaults to receipt time.
- `chat_id` falls back to sender, then sender name, then network.

## Implementors
- [[features/companion-ingest|Companion Ingest]]

## Consumers
- Companion devices described in [[references/iphone-capture|iPhone Capture]]

## Validation rules
- 401 without a valid token; 400 for invalid JSON or schema; 413 over 1 MB.
- Blocklisted networks are dropped ([[decisions/drop-signal-at-ingest|Drop Signal at Ingest]]).
- Dedup per [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]].
- Human-facing copy: [[references/companion-protocol|Companion Protocol]].
