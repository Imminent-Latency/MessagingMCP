---
type: decision
status: accepted
date: "2026-12-12"
related_features:
  - hub-runtime
  - imessage-source
  - mcp-server
last_updated: "2026-12-12"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
---
# Decision: Split Daemon and MCP Processes

## Status
**Accepted**

## Context
Reading chat.db requires Full Disk Access, which macOS grants to the launching app and which covers far more than Messages. If the MCP server read chat.db directly, Claude Desktop would need Full Disk Access.

## Decision
A long-running daemon holds Full Disk Access, polls chat.db and serves the ingest endpoint. The MCP server Claude launches only reads the hub's own store. A per-read sync flag on the MCP command exists for quick trials.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| MCP server reads chat.db directly | One process | Claude Desktop needs Full Disk Access | Grants broad access to the client app |
| Dedicated signed helper app | Narrowest permission | Needs an Xcode-built app | Planned later; too heavy for v0.1 |

## Consequences
Two processes share the store through WAL mode. Under launchd, Full Disk Access goes to the node binary, which is still broad; a dedicated helper remains a follow-up.
