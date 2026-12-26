---
type: decision
status: accepted
date: "2026-12-12"
related_features:
  - "[[features/mcp-server]]"
  - "[[features/companion-ingest]]"
  - "[[features/hub-runtime]]"
last_updated: "2026-12-26"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
aliases:
  - "Decision: Serve MCP over HTTP with Separate Tokens"
summary: "Serve MCP over Streamable HTTP at /mcp on the same listener as ingest, stateless, with a JSON-response transport per request."
---
# Decision: Serve MCP over HTTP with Separate Tokens

## Status
**Accepted**

## Context
With the hub on a VM, Claude can no longer launch it as a local stdio process. Claude Code supports HTTP MCP servers directly; Claude Desktop's config launches local commands only. The phone and Claude need different powers.

## Decision
Serve MCP over Streamable HTTP at `/mcp` on the same listener as ingest, stateless, with a JSON-response transport per request. Protect it with an MCP token separate from the ingest tokens: ingest tokens may only post, the MCP token may only read. Ingest tokens are per device (decided 12 December 2026), one file each, read on every request; the device that owns the matching token is what gets stored, so a lost phone is revoked alone and cannot impersonate another device. Claude Desktop connects through the mcp-remote bridge; stdio remains for SSH use.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| One shared token | Simpler setup | A stolen phone token could read every message | Least privilege matters for a phone |
| One ingest token for all devices | One secret to manage | Revoking a lost phone cuts off every device; device name is self-reported | User chose per-device tokens |
| Stateful sessions | Server-initiated streams | Per-client state, lost on restart | No tool needs server push |
| stdio over SSH only | No HTTP MCP surface | Needs SSH keys and sudo for each client | Kept as a fallback, not the default |

## Consequences
There is one MCP token and one ingest token per device. Rotating the MCP token means deleting its file and restarting; device tokens rotate without a restart. All HTTP MCP clients share the MCP token, so the hub cannot tell agents apart or revoke one of them alone. claude.ai and mobile still cannot connect without a public, OAuth-protected endpoint ([[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]).
