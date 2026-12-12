---
type: concept
related_features:
  - hub-runtime
  - companion-ingest
  - mcp-server
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/concept
  - doctrack/status/active
  - doctrack/audience/agent
---
# Tailnet-Only Exposure

## What it is
The hub speaks plain HTTP and relies on Tailscale for transport security and reachability: it binds only to the VM's Tailscale address, so only devices in the user's tailnet can reach it, and WireGuard encrypts the traffic. Bearer tokens are the second layer.

## Where it appears

```mermaid
graph LR
    C[tailnet-only-exposure] --> Runtime[hub-runtime]
    C --> Ingest[companion-ingest]
    C --> Mcp[mcp-server]
    class C,Runtime,Ingest,Mcp internal-link;
```

- [[features/hub-runtime|Hub Runtime]] — binds loopback by default and warns on any non-Tailscale address; the systemd unit binds the Tailscale IP.
- [[features/companion-ingest|Companion Ingest]] — the iPhone posts over the tailnet; iOS needs an App Transport Security exception for plain HTTP, or HTTPS via Tailscale.
- [[features/mcp-server|MCP Server]] — Claude Code and Claude Desktop reach it from machines in the tailnet.

## Consequences
claude.ai and the Claude mobile apps reach custom connectors from Anthropic's servers, which are outside the tailnet. Supporting them would need a public endpoint with OAuth, which breaks this model and is not built.

## Key decisions
- [[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]]
- [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]]
