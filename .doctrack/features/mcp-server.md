---
feature: mcp-server
type: feature
doctrack_version: "4.0.0"
files:
  - hub/src/mcp-server.ts
  - hub/test/mcp.test.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
---
# MCP Server

## Purpose
The Model Context Protocol server Claude talks to. It exposes read tools over the [[features/message-store|Message Store]] and one bookkeeping write, `mark_read`, which only moves the hub's own read cursor.

## Architecture

```mermaid
flowchart LR
    Claude[Claude Desktop or Claude Code] -->|stdio| Server[mcp-server]
    Server -->|optional beforeRead sync| Imessage[imessage-source]
    Server -->|queries| Store[message-store]
    class Server,Imessage,Store internal-link;
```

Every read result is two text blocks: a fixed warning that message content is third-party data, then the JSON payload ([[concepts/untrusted-message-content|Untrusted Message Content]]).

## Key Files
- `hub/src/mcp-server.ts` — tool registration and result formatting
- `hub/test/mcp.test.ts` — tool list, annotations, end-to-end tool calls over an in-memory transport

## Key Symbols
- `createMcpServer`, `McpOptions`, `UNTRUSTED_NOTE`, `READ_CURSOR`
- Formatting: `formatMessage`, `formatConversation`, `iso` (ISO timestamps), `result` (warning block plus JSON)
- Tests link a client with `connect` and parse responses with `payload`

## Dependencies
- **Interfaces**: [[interfaces/mcp-tool-surface|MCP Tool Surface]]
- **Concepts**: [[concepts/read-only-by-default|Read-Only by Default]]
- **Decisions**: [[decisions/ship-read-only-first|Ship Read-Only First]]
