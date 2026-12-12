---
feature: hub-runtime
type: feature
doctrack_version: "4.0.0"
files:
  - hub/src/cli.ts
  - hub/src/config.ts
  - hub/package.json
  - hub/tsconfig.json
  - deploy/systemd/messagingmcp.service
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
---
# Hub Runtime

## Purpose
The `messagingmcp` command, its configuration, and how it runs as a service on the VM.

## Architecture

```mermaid
flowchart TD
    Cli[messagingmcp CLI] -->|serve| Http[companion-ingest]
    Cli -->|mcp| Mcp[mcp-server]
    Cli -->|token ingest or mcp| Config[configuration]
    Systemd[systemd unit] -->|runs serve on the Tailscale IP| Cli
    class Http,Mcp,Config internal-link;
```

| Command | What it runs |
|---------|--------------|
| `serve` | HTTP listener with ingest and, unless disabled, `/mcp`; binds loopback by default |
| `mcp` | MCP server on stdio |
| `token ingest` / `token mcp` | prints a token, creating it on first use |

- `isTailscaleAddress` checks for 100.64.0.0/10 and fd7a:115c:a1e0::/48; `serve` warns when bound to anything that is neither that nor loopback (`isLoopback`).
- Bind errors are explained: port in use, or an address that does not exist yet (Tailscale down).
- `isEntryPoint` resolves symlinks, so the CLI also runs through the npm bin link while tests can import it.
- All logging (`log`) goes to stderr, because stdout carries MCP traffic in stdio mode; `main` dispatches, `flag` and `option` parse arguments, `HELP` is the usage text.
- The systemd unit reads the bind address and port from an environment file, keeps state in a 0700 state directory, restarts on failure (covering Tailscale coming up late) and applies sandboxing options.

## Key Files
- `hub/src/cli.ts` — command dispatch and listener startup
- `hub/src/config.ts` — paths (`dataDir`, `storePath`), tokens (`ingestToken`, `mcpToken`), `blocklist`
- `hub/package.json`, `hub/tsconfig.json` — build (clears dist first) and test scripts
- `deploy/systemd/messagingmcp.service` — service unit

## Components
- [[components/hub-runtime/configuration|Configuration]]

## Dependencies
- **Decisions**: [[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]], [[decisions/chose-node-builtin-sqlite|Chose Node's Built-in SQLite]]
- **Concepts**: [[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]
- **Guides**: [[guides/deployment|Deployment Guide]]
