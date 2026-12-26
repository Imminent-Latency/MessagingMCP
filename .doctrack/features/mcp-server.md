---
feature: mcp-server
type: feature
doctrack_version: "4.1.0"
files:
  - hub/src/mcp-server.ts
  - hub/test/mcp.test.ts
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
depends_on:
  - "[[features/message-store]]"
aliases:
  - "MCP Server"
summary: "The Model Context Protocol server that gives Claude and other agents read tools over the message store."
---
# MCP Server

## Purpose
The Model Context Protocol server that Claude and other agents talk to. It exposes read tools over the [[features/message-store|Message Store]] and one bookkeeping write, `mark_read`, which only moves the hub's own read cursor.

## Architecture

```mermaid
flowchart LR
    Code[Claude Code] -->|HTTP /mcp| Http[hub server]
    Desktop[Claude Desktop] -->|mcp-remote bridge| Http
    Other[Other MCP clients] -->|HTTP /mcp| Http
    Http -->|new server per request| Server[mcp-server]
    Ssh[stdio over SSH] --> Server
    Server -->|queries| Store[message-store]
    class Server,Store internal-link;
```

- Over HTTP, the [[features/companion-ingest|hub server]] builds a fresh server and stateless transport for every POST, so no per-client state lives in the process.
- The `mcp` CLI command serves the same tools on stdio.
- HTTP clients share one MCP token; stdio clients need access to the store file instead. All clients of one store share one read cursor (`READ_CURSOR`, state key `claude.read_cursor`). `mark_read` from one agent hides those items from the others. An agent can pass `since_id` to keep its own position.
- Every read result is two text blocks: a fixed warning that content is third-party data, then JSON ([[concepts/untrusted-message-content|Untrusted Message Content]]). Messages include `via_device`.

## Key Files
- `hub/src/mcp-server.ts` — tool registration and result formatting
- `hub/test/mcp.test.ts` — tool list, annotations, end-to-end calls over an in-memory transport (helpers `connect`, `payload`)

## Key Symbols
- `createMcpServer`, `McpOptions`, `UNTRUSTED_NOTE`, `READ_CURSOR`
- Formatting: `formatMessage`, `formatConversation`, `iso`, `result`

## Dependencies
- **Interfaces**: [[interfaces/mcp-tool-surface|MCP Tool Surface]]
- **Concepts**: [[concepts/read-only-by-default|Read-Only by Default]]
- **Decisions**: [[decisions/ship-read-only-first|Ship Read-Only First]], [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]]
