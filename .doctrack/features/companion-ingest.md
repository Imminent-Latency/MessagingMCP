---
feature: companion-ingest
type: feature
doctrack_version: "4.0.0"
files:
  - hub/src/hub-server.ts
  - hub/test/hub-server.test.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
---
# Companion Ingest

## Purpose
The hub's HTTP listener. Its main job is the ingest endpoint where the IosMessagingHub iPhone app (or a Shortcuts automation) posts messages and notifications into the [[features/message-store|Message Store]]. The same listener also carries the `/mcp` route for [[features/mcp-server|MCP Server]], each behind its own token.

## Architecture

```mermaid
sequenceDiagram
    participant Phone as iPhone app
    participant Hub as hub server
    participant Store as message store
    Phone->>Hub: POST /v1/ingest (ingest token, JSON)
    Hub->>Hub: token check, size check, schema validation
    Hub->>Hub: drop blocklisted networks, derive ids
    Hub->>Store: insertMany
    Hub-->>Phone: accepted, duplicates, blocked
```

| Route | Auth | Handler |
|-------|------|---------|
| `GET /v1/health` | none | inline |
| `POST /v1/ingest` | ingest token | `handleIngest` |
| `POST /mcp` | MCP token | `handleMcp` (stateless Streamable HTTP; GET and DELETE return 405) |

- `tokenMatches` hashes both sides and compares in constant time.
- `readJson` refuses bodies over 1 MB from Content-Length (413) before reading; `readBody` cuts off streamed bodies past the cap.
- Items without an external id get a content-derived id ([[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]).

## Key Files
- `hub/src/hub-server.ts` — schema, conversion, routing
- `hub/test/hub-server.test.ts` — auth, batching, dedup, blocklist, payload limits, MCP over HTTP, token separation, Tailscale address check (helpers `withServer`, `post`, `mcpClient`)

## Key Symbols
- `createHubServer`, `HubServerOptions`, `IngestItem` (zod schema), `IngestBody`, `toStoreMessages`, `isBlocked`
- Helpers: `parseSentAt`, `tokenMatches`, `handleIngest`, `handleMcp`, `readJson`, `readBody`, `send`

## Dependencies
- **Interfaces**: [[interfaces/companion-ingest-api|Companion Ingest API]], [[interfaces/mcp-tool-surface|MCP Tool Surface]]
- **Decisions**: [[decisions/drop-signal-at-ingest|Drop Signal at Ingest]], [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]]
- **Concepts**: [[concepts/untrusted-message-content|Untrusted Message Content]], [[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]
- **Reference**: [[references/companion-protocol|Companion Protocol]], [[references/iphone-capture|iPhone Capture]]
