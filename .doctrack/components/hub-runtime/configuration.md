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
| `dataDir` | Application Support folder on macOS, a dot-folder in home elsewhere; created with mode 700 | `MESSAGINGMCP_HOME` |
| `storePath` | store.sqlite in the data folder | `MESSAGINGMCP_STORE` |
| `chatDbPath` | Messages database in the user's Library | `MESSAGINGMCP_CHAT_DB` |
| `addressBookDir` | AddressBook folder in Application Support | `MESSAGINGMCP_ADDRESSBOOK_DIR` |
| `blocklist` | signal and org.whispersystems, plus extras | `MESSAGINGMCP_BLOCKLIST` |
| `ingestToken` | 32 random bytes, base64url, written with mode 600 on first use | `MESSAGINGMCP_INGEST_TOKEN` |

## Key Symbols
- `dataDir`, `storePath`, `chatDbPath`, `addressBookDir`, `blocklist`, `ingestToken`

## Relationships
- **Parent feature**: [[features/hub-runtime|Hub Runtime]]
- **Used by**: [[features/companion-ingest|Companion Ingest]] (token, blocklist), [[features/imessage-source|iMessage Source]] (paths)
