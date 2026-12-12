---
type: concept
related_features:
  - mcp-server
  - imessage-source
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/concept
  - doctrack/status/active
  - doctrack/audience/agent
---
# Read-Only by Default

## What it is
Nothing in the hub changes anything on a messaging network. Sources are opened read-only, and the MCP surface has no send tool. The one write tool, `mark_read`, moves the hub's own cursor and is annotated as non-destructive and closed-world.

## Where it appears

```mermaid
graph LR
    C[read-only-by-default] --> Mcp[mcp-server]
    C --> Imessage[imessage-source]
    class C,Mcp,Imessage internal-link;
```

- [[features/mcp-server|MCP Server]] — read tools carry readOnlyHint; all tools carry openWorldHint false; a test asserts the exact tool list.
- [[features/imessage-source|iMessage Source]] — opens the Messages and Contacts databases with readOnly set.

## Future sending
Planned sending must keep this property for reads and add sends as a separate, normally disabled tool set with a server-side draft, confirm step, recipient allowlist and rate limits.

## Key decisions
- [[decisions/ship-read-only-first|Ship Read-Only First]]
