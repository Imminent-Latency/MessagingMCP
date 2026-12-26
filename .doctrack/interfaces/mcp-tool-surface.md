---
type: interface
implementors:
  - "[[features/mcp-server]]"
consumers:
  - Claude
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/interface
  - doctrack/status/active
  - doctrack/audience/agent
aliases:
  - "Interface: MCP Tool Surface"
summary: "The six MCP tools the hub offers, their limits, and the rules every tool follows."
---
# Interface: MCP Tool Surface

## Contract

```mermaid
classDiagram
    class MessagingTools {
        +list_sources() unread, sources
        +list_new_messages(since_id, limit, network) messages, last_id, more_available
        +mark_read(up_to_id) read_cursor
        +recent_conversations(limit, network) conversations
        +get_conversation(network, chat_id, limit, before_id) messages, oldest_id
        +search_messages(query, limit, network) messages
    }
```

| Tool | Annotations | Notes |
|------|-------------|-------|
| `list_sources` | read-only | counts per source and network, unread total |
| `list_new_messages` | read-only | incoming only, oldest first, max 200 |
| `mark_read` | non-destructive, idempotent | moves the one cursor all clients share; ignores an id below the cursor it reads; clamped to max id. The read and write are separate, so two processes marking at once can still move it back |
| `recent_conversations` | read-only | latest activity first, max 100 |
| `get_conversation` | read-only | oldest first; page with before_id |
| `search_messages` | read-only | prefix match on all words, newest first |

The `network` filter is case-insensitive: networks are stored lower-cased and filters are lower-cased to match, so `net.whatsapp.WhatsApp` works.

Messages come back with id, network, kind, chat id and name, from (me, a name or a handle), sender handle, ISO time, via_device and body.

Transports: Streamable HTTP at `/mcp` (stateless, JSON responses, MCP token) and stdio via the `mcp` command.

## Implementors
- [[features/mcp-server|MCP Server]]

## Consumers
- Claude Code and other MCP clients (HTTP), Claude Desktop (through the mcp-remote bridge), anything on the VM (stdio). See [[guides/deployment|Deployment Guide]].

## Validation rules
- Every tool is closed-world (openWorldHint false).
- Read results start with the untrusted-content warning ([[concepts/untrusted-message-content|Untrusted Message Content]]).
- Adding a tool means updating the tool-list assertion in the MCP test.
