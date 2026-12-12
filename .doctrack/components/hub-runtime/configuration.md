---
feature: hub-runtime
type: component
files:
  - hub/src/config.ts
  - hub/test/config.test.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/component
  - doctrack/status/active
  - doctrack/audience/agent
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

There is no environment override for ingest tokens. Rotating the MCP token means deleting its file and restarting.

## Key Symbols
- `dataDir`, `storePath`, `blocklist`, `newToken`, `mcpToken`
- `ingestToken`, `ingestTokens`, `rotateIngestToken`, `revokeIngestToken`, `isValidDeviceName`, `ingestTokenDir`, `deviceTokenPath`, `DEVICE_NAME`

## Relationships
- **Parent feature**: [[features/hub-runtime|Hub Runtime]]
- **Used by**: [[features/companion-ingest|Companion Ingest]] (tokens, blocklist)
- **Decision**: [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]]
- **Tests**: hub/test/config.test.ts
