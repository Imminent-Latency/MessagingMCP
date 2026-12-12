---
feature: companion-ingest
type: feature
doctrack_version: "4.0.0"
files:
  - hub/src/ingest-server.ts
  - hub/test/ingest.test.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
---
# Companion Ingest

## Purpose
An authenticated HTTP endpoint where devices that see messages the Mac cannot read (an iPhone Shortcuts automation, a native companion app, a Bluetooth notification relay) post them into the [[features/message-store|Message Store]].

## Architecture

```mermaid
sequenceDiagram
    participant Device as Companion device
    participant Hub as ingest server
    participant Store as message store
    Device->>Hub: POST /v1/ingest (Bearer token, JSON)
    Hub->>Hub: size check, token check, schema validation
    Hub->>Hub: drop blocklisted networks, derive ids
    Hub->>Store: insertMany
    Hub-->>Device: accepted, duplicates, blocked
```

- Token comparison hashes both sides and uses a constant-time compare.
- Requests over 1 MB are refused with 413 from the Content-Length header before reading; streamed bodies that exceed it are cut off.
- Items without an external id get a content-derived id so retries and double-fired automations store once ([[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]).

## Key Files
- `hub/src/ingest-server.ts` — schema, conversion and HTTP server
- `hub/test/ingest.test.ts` — auth, batching, dedup, blocklist, malformed and oversized payloads

## Key Symbols
- `IngestItem` (zod schema), `toStoreMessages`, `isBlocked`, `createIngestServer`, `IngestServerOptions`
- Helpers: `parseSentAt` (ISO, seconds or milliseconds), `tokenMatches` (constant-time bearer check), `readBody` (size-capped body reader), `send` (JSON responses)
- Tests start a real server on a random port with `withServer` and call it through `post`

## Dependencies
- **Interfaces**: [[interfaces/companion-ingest-api|Companion Ingest API]]
- **Decisions**: [[decisions/drop-signal-at-ingest|Drop Signal at Ingest]]
- **Concepts**: [[concepts/untrusted-message-content|Untrusted Message Content]]
- **Reference**: [[references/companion-protocol|Companion Protocol]], [[references/iphone-capture|iPhone Capture]]
