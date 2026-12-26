---
type: decision
status: deprecated
date: "2026-12-12"
related_features:
  - "[[features/hub-runtime]]"
  - "[[features/mcp-server]]"
last_updated: "2026-12-12"
tags:
  - doctrack/type/decision
  - doctrack/status/deprecated
  - doctrack/audience/agent
aliases:
  - "Decision: Split Daemon and MCP Processes"
summary: "A long-running daemon held Full Disk Access and polled the database; the MCP server Claude launched only read the hub's store."
---
# Decision: Split Daemon and MCP Processes

## Status
**Superseded by [[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]]**

## Context
On the Mac version, reading the Messages database required Full Disk Access, which macOS grants to the launching app. If the MCP server read it directly, Claude Desktop would have needed Full Disk Access.

## Decision
A long-running daemon held Full Disk Access and polled the database; the MCP server Claude launched only read the hub's store.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| MCP server reads chat.db directly | One process | Claude Desktop needs Full Disk Access | Grants broad access to the client app |

## Consequences
No longer applies: the VM has no Messages database, and the single `serve` process now handles ingest and MCP. The code is on the `claude/mac-hub` branch.
