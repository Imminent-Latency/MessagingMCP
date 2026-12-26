---
feature: hub-runtime
type: feature
doctrack_version: "4.1.0"
files:
  - hub/src/cli.ts
  - hub/src/config.ts
  - hub/package.json
  - hub/tsconfig.json
  - deploy/systemd/messagingmcp.service
  - hub/test/config.test.ts
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
aliases:
  - "Hub Runtime"
summary: "The messagingmcp command, its configuration, and how it runs as a service on the VM."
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
    Systemd[systemd unit] -->|runs serve on loopback| Cli
    class Http,Mcp,Config internal-link;
```

| Command | What it runs |
|---------|--------------|
| `serve` | HTTP listener with ingest and, unless disabled, `/mcp`; binds loopback by default. With a saved Matrix session and without `--no-matrix`, `startMatrix` also runs the [[features/matrix-source\|Matrix Source]] loop |
| `mcp` | MCP server on stdio |
| `token ingest <device>` | prints that device's ingest token, creating it on first use |
| `token rotate` / `token revoke <device>`, `token list` | manage device tokens without a restart |
| `token mcp` | prints Claude's token |
| `matrix login --homeserver --user` | logs in as device `messagingmcp-hub`, password read by `readSecret` (no echo on a terminal, first line of stdin otherwise), saves the session |
| `matrix status` / `matrix logout` | whoami plus per-network counts / ends the device session and deletes the session file (`matrixCommand`) |

- `isTailscaleAddress` checks for 100.64.0.0/10 and fd7a:115c:a1e0::/48; `serve` warns when bound to anything that is neither that nor loopback (`isLoopback`).
- Bind errors are explained: port in use, or an address that does not exist yet (Tailscale down).
- `isEntryPoint` resolves symlinks, so the CLI also runs through the npm bin link while tests can import it.
- All logging (`log`) goes to stderr, because stdout carries MCP traffic in stdio mode; `main` dispatches, `flag` and `option` parse arguments, `HELP` is the usage text.
- The systemd unit binds 127.0.0.1:8765, keeps state in a 0700 state directory, restarts on failure and applies sandboxing options. `tailscale serve` publishes it to the tailnet over HTTPS ([[decisions/publish-with-tailscale-serve|Publish with Tailscale Serve]]).

## Key Files
- `hub/src/cli.ts` — command dispatch and listener startup
- `hub/src/config.ts` — paths (`dataDir`, `storePath`), tokens (`mcpToken`, `ingestToken`, `ingestTokens`, `rotateIngestToken`, `revokeIngestToken`, helpers `newToken`, `isValidDeviceName`, `ingestTokenDir`, `deviceTokenPath`), `blocklist`
- `hub/test/config.test.ts` — device token lifecycle and name validation
- `hub/package.json`, `hub/tsconfig.json` — build (clears dist first) and test scripts
- `deploy/systemd/messagingmcp.service` — service unit

## Components
- [[components/hub-runtime/configuration|Configuration]]

## Dependencies
- **Decisions**: [[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]], [[decisions/chose-node-builtin-sqlite|Chose Node's Built-in SQLite]]
- **Concepts**: [[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]
- **Guides**: [[guides/deployment|Deployment Guide]]
