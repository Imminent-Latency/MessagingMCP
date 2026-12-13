---
type: concept
related_features:
  - mcp-server
  - companion-ingest
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/concept
  - doctrack/status/active
  - doctrack/audience/agent
---
# Read-Only by Default

## What it is
Nothing in the hub changes anything on a messaging network. The MCP surface has no send tool; the one write tool, `mark_read`, moves the hub's own cursor and is annotated as non-destructive and closed-world. Read and write access are also split by token: the MCP token can read but not post, each device's ingest token can post but not read.

## Where it appears

```mermaid
graph LR
    C[read-only-by-default] --> Mcp[mcp-server]
    C --> Ingest[companion-ingest]
    class C,Mcp,Ingest internal-link;
```

- [[features/mcp-server|MCP Server]] — read tools carry readOnlyHint; all tools carry openWorldHint false; a test asserts the exact tool list.
- [[features/companion-ingest|Companion Ingest]] — enforces the token split per route.

## Future sending
Sending must keep reads as they are and add sends as a separate, normally disabled tool set: Claude drafts, the hub stores the draft, and the user confirms before anything leaves, with a recipient allowlist and rate limits. With the hub on a VM, delivery goes back through the phone or an optional connector; the proposal is in [[references/sending-design|Sending Design]].

## Key decisions
- [[decisions/ship-read-only-first|Ship Read-Only First]]
