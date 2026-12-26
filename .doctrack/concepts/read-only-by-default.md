---
type: concept
related_features:
  - "[[features/mcp-server]]"
  - "[[features/companion-ingest]]"
  - "[[features/matrix-source]]"
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/concept
  - doctrack/status/active
  - doctrack/audience/agent
aliases:
  - "Read-Only by Default"
summary: "Nothing in the hub changes anything on a messaging network."
---
# Read-Only by Default

## What it is
Nothing in the hub changes anything on a messaging network. The MCP surface has no send tool; the one write tool, `mark_read`, moves the hub's own cursor and is annotated as non-destructive and closed-world. Read and write access are also split by token: the MCP token can read but not post, each device's ingest token can post but not read.

## Where it appears

```mermaid
graph LR
    C[read-only-by-default] --> Mcp[mcp-server]
    C --> Ingest[companion-ingest]
    C --> Matrix[matrix-source]
    class C,Mcp,Ingest,Matrix internal-link;
```

- [[features/mcp-server|MCP Server]] — read tools carry readOnlyHint; all tools carry openWorldHint false; a test asserts the exact tool list.
- [[features/companion-ingest|Companion Ingest]] — enforces the token split per route.
- [[features/matrix-source|Matrix Source]] holds a token that could post as the user in every bridged chat. The code only syncs and reads: it never sends, joins, leaves or accepts an invite.

## Future sending
Sending must keep reads as they are and add sends as a separate, normally disabled tool set: an agent drafts, the hub stores the draft, and the user confirms before anything leaves, with a recipient allowlist and rate limits. Delivery would go through the phone, or through a Matrix bridge for bridged networks. The design is in [[references/sending-design|Sending Design]].

## Key decisions
- [[decisions/ship-read-only-first|Ship Read-Only First]]
