---
type: concept
related_features:
  - "[[features/mcp-server]]"
  - "[[features/companion-ingest]]"
  - "[[features/message-store]]"
  - "[[features/matrix-source]]"
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/concept
  - doctrack/status/active
  - doctrack/audience/agent
aliases:
  - "Untrusted Message Content"
summary: "Every message body, sender name, chat name and app label in the hub was written by someone other than the user."
---
# Untrusted Message Content

## What it is
Every message body, sender name, chat name and app label in the hub was written by someone other than the user. Once it reaches an agent it is a prompt-injection channel. Combined with private data and any outbound action, it lets a stranger's message steer the agent into leaking data. The hub treats that content as data at every boundary.

## Where it appears

```mermaid
graph LR
    C[untrusted-message-content] --> Mcp[mcp-server]
    C --> Ingest[companion-ingest]
    C --> Store[message-store]
    C --> Matrix[matrix-source]
    class C,Mcp,Ingest,Store,Matrix internal-link;
```

- [[features/mcp-server|MCP Server]] — prefixes every read result with a fixed warning block and returns content as JSON fields, never as free prose.
- [[features/companion-ingest|Companion Ingest]] — validates and size-limits every field; content is never interpreted.
- [[features/matrix-source|Matrix Source]] stores bridged text as data and cuts bodies at 20,000 characters.
- [[features/message-store|Message Store]] — search input is rewritten into quoted FTS terms so user or model text cannot inject FTS syntax.

## Limits
The warning reduces risk but does not remove it. The structural defence is having no send tool yet ([[concepts/read-only-by-default|Read-Only by Default]]).

## Key decisions
- [[decisions/ship-read-only-first|Ship Read-Only First]]
