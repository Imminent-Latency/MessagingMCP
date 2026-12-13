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
The hub listens on loopback only, and `tailscale serve` publishes it to the tailnet as HTTPS at the VM's MagicDNS name. Only devices in the user's tailnet can reach it; WireGuard and TLS encrypt the traffic. Bearer tokens are the second layer.

## Where it appears

```mermaid
graph LR
    C[tailnet-only-exposure] --> Runtime[hub-runtime]
    C --> Ingest[companion-ingest]
    C --> Mcp[mcp-server]
    class C,Runtime,Ingest,Mcp internal-link;
```

- [[features/hub-runtime|Hub Runtime]] — binds loopback and warns on any non-loopback, non-Tailscale address; the systemd unit binds loopback.
- [[features/companion-ingest|Companion Ingest]] — the iPhone posts HTTPS over the tailnet, so no App Transport Security exception is needed.
- [[features/mcp-server|MCP Server]] — Claude Code and Claude Desktop reach it from machines in the tailnet.

## Consequences
claude.ai and the Claude mobile apps reach custom connectors from Anthropic's servers, which are outside the tailnet. Supporting them would need a public endpoint (Funnel) with OAuth. The user has ruled that out for now: first confirm that messages are collected properly. The hub may later move off the home network, for example to Fly, to limit the blast radius.

## Key decisions
- [[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]]
- [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]]
- [[decisions/publish-with-tailscale-serve|Publish with Tailscale Serve]]
