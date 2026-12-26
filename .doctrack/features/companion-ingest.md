---
feature: companion-ingest
type: feature
doctrack_version: "4.1.0"
files:
  - hub/src/hub-server.ts
  - hub/test/hub-server.test.ts
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
depends_on:
  - "[[features/message-store]]"
aliases:
  - "Companion Ingest"
summary: "The hub's HTTP listener: it takes messages posted to /v1/ingest and carries the /mcp route."
---
# Companion Ingest

## Purpose
The hub's HTTP listener. Its main job is the ingest endpoint, where a Shortcuts automation or an app on the phone posts messages and notifications into the [[features/message-store|Message Store]]. The IosMessagingHub app is meant to use it but does not yet ([[interfaces/companion-ingest-api|Companion Ingest API]]). The same listener also carries the `/mcp` route for [[features/mcp-server|MCP Server]], each behind its own token.

## Architecture

```mermaid
sequenceDiagram
    participant Phone as iPhone app
    participant Hub as hub server
    participant Store as message store
    Phone->>Hub: POST /v1/ingest over HTTPS (device token, JSON)
    Hub->>Hub: find the device whose token matches, size check, schema validation
    Hub->>Hub: drop blocklisted networks, derive ids
    Hub->>Store: insertMany
    Hub-->>Phone: accepted, duplicates, blocked
```

| Route | Auth | Handler |
|-------|------|---------|
| `GET /v1/health` | none | inline |
| `POST /v1/ingest` | a device's ingest token | `handleIngest` |
| `POST /mcp` | MCP token | `handleMcp` (stateless Streamable HTTP; GET and DELETE return 405) |

- `ingestTokens` (from [[components/hub-runtime/configuration|Configuration]]) is read on every request, so new and revoked devices apply without a restart. `ingestDevice` compares the header against every device token with `tokenMatches` (hashed, constant time) and returns the owning device, which is stored with each item; any device name in the body is ignored.
- `readJson` refuses bodies over 1 MB (`MAX_REQUEST_BYTES`) from Content-Length (413) before reading; `readBody` cuts off streamed bodies past the cap. `MAX_ITEMS` is 200 per request and `MAX_BODY_CHARS` is 20,000 per item.
- Items without an external id get a content-derived id ([[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]).

## Key Files
- `hub/src/hub-server.ts` — schema, conversion, routing
- `hub/test/hub-server.test.ts` — auth, batching, dedup, blocklist, payload limits, MCP over HTTP, token separation, device taken from the token and revocation, Tailscale address check (helpers `withServer`, `post`, `mcpClient`)

## Key Symbols
- `createHubServer`, `HubServerOptions`, `IngestItem` (zod schema), `IngestBody`, `toStoreMessages`, `isBlocked`
- Helpers: `parseSentAt`, `tokenMatches`, `ingestDevice`, `handleIngest`, `handleMcp`, `readJson`, `readBody`, `send`

## Dependencies
- **Interfaces**: [[interfaces/companion-ingest-api|Companion Ingest API]], [[interfaces/mcp-tool-surface|MCP Tool Surface]]
- **Decisions**: [[decisions/drop-signal-at-ingest|Drop Signal at Ingest]], [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]], [[decisions/publish-with-tailscale-serve|Publish with Tailscale Serve]]
- **Concepts**: [[concepts/untrusted-message-content|Untrusted Message Content]], [[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]
- **Reference**: [[references/companion-protocol|Companion Protocol]], [[references/iphone-capture|iPhone Capture]]
