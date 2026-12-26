---
feature: matrix-source
type: feature
doctrack_version: "4.1.0"
files:
  - hub/src/matrix.ts
  - hub/test/matrix.test.ts
  - docs/matrix-source.md
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
depends_on:
  - "[[features/message-store]]"
aliases:
  - "Matrix Source"
summary: "Copies messages from Matrix rooms that a mautrix bridge manages (Discord first) into the Message Store."
---
# Matrix Source

## Purpose
Copies messages from Matrix rooms that a mautrix bridge manages (Discord first) into the [[features/message-store|Message Store]]. The hub logs in to the homeserver as the user, as a device of its own, and runs a `/sync` loop. It only reads: no sends, joins, leaves or accepted invites, because the same token could post as the user in every bridged chat ([[concepts/read-only-by-default|Read-Only by Default]]).

## Architecture

```mermaid
sequenceDiagram
    participant Hub as MatrixSource
    participant HS as Synapse
    participant Store as message store
    Hub->>HS: GET /sync (since = saved next_batch, filter)
    HS-->>Hub: joined rooms: state, timeline, limited, prev_batch
    Hub->>HS: GET /rooms/{id}/state (first sight of a room only)
    Hub->>HS: GET /rooms/{id}/messages dir=b (limited timeline, back to the window)
    Hub->>HS: GET member state (unknown sender name)
    Hub->>Store: insertMany (source matrix, external id = event id)
    Hub->>Store: setState matrix.next_batch
```

- `bridgeInfo` reads the room's `m.bridge` or `uk.half-shot.bridge` state and maps the protocol id to a network (`PROTOCOL_NETWORKS`: `discordgo` to `discord`, `facebook` to `messenger`). Rooms without one are remembered as not bridged and skipped.
- Room facts (network, bridge bot, name) are kept in the store's state table under `matrix.room:<id>`, so each room is checked once. The blocklist ([[decisions/drop-signal-at-ingest|Drop Signal at Ingest]]) and the optional network allowlist are checked against the network and the bridge's own id and name.
- History kept: events from the backfill window onwards, or from the last stored message when the hub was down longer than the window. `backfill` pages back at most `MAX_BACKFILL_PAGES` pages per room.
- `messageBody` keeps text, notices and emotes, labels media, strips reply fallbacks with `stripReplyFallback`, skips edits and cuts at 20,000 characters. The bridge bot's notices and encrypted events are not stored; an encrypted room is logged once.
- The loop retries with a growing delay (1 s to 60 s). A 401 or `M_UNKNOWN_TOKEN` (`isAuthError`) stops it until the user logs in again.
- `normaliseHomeserver` refuses plain HTTP except on loopback or a Tailscale address, since the token goes with every request ([[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]).

## Key Files
- `hub/src/matrix.ts` — `MatrixClient` (login, logout, whoami, sync, messages, state), `MatrixSource` (sync loop), mapping helpers
- `hub/test/matrix.test.ts` — a fake homeserver (`fakeHomeserver`) covering bridged-room filtering, resume from the saved token, backfill limits, rooms learned from state, network allowlist, encrypted rooms, retry and auth stop, login and session file mode, settings, URL checks, content mapping
- `docs/matrix-source.md` — setup and behaviour for the user

## Key Symbols
- `MatrixClient`, `MatrixSource`, `MatrixSourceOptions`, `MatrixSession`, `MatrixError`, `isAuthError`, `normaliseHomeserver`
- `bridgeInfo`, `BridgeInfo`, `PROTOCOL_NETWORKS`, `messageBody`, `stripReplyFallback`, `syncFilter`, `SyncStats`, `DEVICE_DISPLAY_NAME`

## Dependencies
- **Configuration**: [[components/hub-runtime/configuration|Configuration]] (session file, settings, blocklist)
- **Started by**: [[features/hub-runtime|Hub Runtime]] (`serve`, `matrix` commands)
- **Interfaces**: [[interfaces/store-schema|Store Schema]]
- **Concepts**: [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]], [[concepts/untrusted-message-content|Untrusted Message Content]]
