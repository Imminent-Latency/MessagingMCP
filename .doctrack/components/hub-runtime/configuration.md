---
feature: "[[features/hub-runtime]]"
type: component
files:
  - hub/src/config.ts
  - hub/test/config.test.ts
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/component
  - doctrack/status/active
  - doctrack/audience/agent
used_by:
  - "[[features/companion-ingest|Companion Ingest]]"
  - "[[features/matrix-source|Matrix Source]]"
related:
  - "[[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]]"
aliases:
  - "Configuration"
summary: "Resolves every path and secret the hub uses, and manages the per-device ingest tokens."
---
# Configuration

## Responsibility
Resolves every path and secret the hub uses, and manages the per-device ingest tokens.

## Internal Logic

| Function | Default | Override |
|----------|---------|----------|
| `dataDir` | XDG data folder (or the local share folder in home), created with mode 700; the systemd unit points it at the service state directory | `MESSAGINGMCP_HOME` |
| `storePath` | store.sqlite in the data folder | `MESSAGINGMCP_STORE` |
| `blocklist` | signal and org.whispersystems, plus extras | `MESSAGINGMCP_BLOCKLIST` |
| `mcpToken` | 32 random bytes, base64url, in the mcp-token file, mode 600, created on first use | `MESSAGINGMCP_MCP_TOKEN` |

Ingest tokens, one per device, live in the ingest-tokens folder (mode 700) as one `<device>.token` file each (mode 600), all created by `newToken`:

- `ingestToken(device)` returns the device's token, creating it on first use.
- `rotateIngestToken(device)` replaces it; `revokeIngestToken(device)` deletes it.
- `ingestTokens()` reads every file fresh, so the server applies changes without a restart.
- Device names must match `DEVICE_NAME` (lower-case letters, digits, dot, dash, underscore, up to 64 characters), checked by `isValidDeviceName` in `deviceTokenPath`, because they become file names. `ingestTokenDir` creates the folder.

The Matrix session (homeserver, user id, device id, access token) is `matrix-session.json` in the data folder, mode 600: `writeMatrixSession`, `readMatrixSession` (null when absent, an error when incomplete), `deleteMatrixSession`, `matrixSessionPath`. `matrixSettings` reads `MESSAGINGMCP_MATRIX_NETWORKS` (allowlist, lower-cased) and `MESSAGINGMCP_MATRIX_BACKFILL_DAYS` (default 3, 0 to 365).

There is no environment override for ingest tokens. Rotating the MCP token means deleting its file and restarting.

## Key Symbols
- `dataDir`, `storePath`, `blocklist`, `newToken`, `mcpToken`
- `ingestToken`, `ingestTokens`, `rotateIngestToken`, `revokeIngestToken`, `isValidDeviceName`, `ingestTokenDir`, `deviceTokenPath`, `DEVICE_NAME`
- `matrixSessionPath`, `readMatrixSession`, `writeMatrixSession`, `deleteMatrixSession`, `matrixSettings`, `MatrixSettings`

## Relationships
- **Used by**: [[features/companion-ingest|Companion Ingest]] (tokens, blocklist), [[features/matrix-source|Matrix Source]] (session, settings, blocklist)
- **Tests**: hub/test/config.test.ts, hub/test/matrix.test.ts (session file, settings)
