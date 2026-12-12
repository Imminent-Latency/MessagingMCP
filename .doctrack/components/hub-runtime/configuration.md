---
feature: hub-runtime
type: component
files:
  - hub/src/config.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/component
  - doctrack/status/active
  - doctrack/audience/agent
---
# Configuration

## Responsibility
Resolves every path and secret the hub uses, with an environment-variable override for each.

## Internal Logic

| Function | Default | Override |
|----------|---------|----------|
| `dataDir` | XDG data folder (or the local share folder in home), created with mode 700; the systemd unit points it at the service state directory | `MESSAGINGMCP_HOME` |
| `storePath` | store.sqlite in the data folder | `MESSAGINGMCP_STORE` |
| `blocklist` | signal and org.whispersystems, plus extras | `MESSAGINGMCP_BLOCKLIST` |
| `ingestToken` | 32 random bytes, base64url, written with mode 600 on first use | `MESSAGINGMCP_INGEST_TOKEN` |
| `mcpToken` | same, in its own file | `MESSAGINGMCP_MCP_TOKEN` |

Both tokens go through the shared `token` helper. Deleting a token file and restarting rotates it.

## Key Symbols
- `dataDir`, `storePath`, `blocklist`, `token`, `ingestToken`, `mcpToken`

## Relationships
- **Parent feature**: [[features/hub-runtime|Hub Runtime]]
- **Used by**: [[features/companion-ingest|Companion Ingest]] (tokens, blocklist)
- **Decision**: [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]]
