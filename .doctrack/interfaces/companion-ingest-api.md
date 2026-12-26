---
type: interface
implementors:
  - "[[features/companion-ingest]]"
consumers:
  - IosMessagingHub iPhone app
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/interface
  - doctrack/status/active
  - doctrack/audience/agent
aliases:
  - "Interface: Companion Ingest API"
summary: "The HTTP contract for posting messages and notifications to the hub with a per-device token."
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
- `POST /v1/ingest` takes one item or an items array (1 to 200) with the posting device's own ingest token, over HTTPS at the VM's MagicDNS name.
- Notifications map as: bundle id to network, title to sender_name, subtitle to chat_name, body to body.

Only `network` is required.

| Field | Rule |
|-------|------|
| `network` | 1 to 128 characters, stored lower-cased. An app bundle id for notifications, sms or imessage for Messages |
| `kind` | message (default) or notification |
| `body` | at most 20,000 characters |
| `sent_at` | ISO 8601, or Unix seconds or milliseconds. Missing or unparsable values become the receipt time |
| `external_id` | recommended; makes retries safe |
| `chat_id` | falls back to sender, then sender name, then network |
| `device` | accepted but ignored: the stored device is the one that owns the token |

## Implementors
- [[features/companion-ingest|Companion Ingest]]

## Consumers
- Shortcuts automations ([[references/iphone-capture|iPhone Capture]])
- The IosMessagingHub iPhone app is meant to be a consumer but does not follow this contract yet. As of 26 December 2026 its `HubClient` calls an `ingest_message` MCP tool that the hub does not have.

## Validation rules
- 401 without a valid, unrevoked device token (the MCP token is refused here); 400 for invalid JSON or schema; 413 over 1 MB.
- Blocklisted networks are dropped ([[decisions/drop-signal-at-ingest|Drop Signal at Ingest]]).
- Dedup per [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]].
- Changes must be additive or go to a new path version. Human-facing copy: [[references/companion-protocol|Companion Protocol]].
