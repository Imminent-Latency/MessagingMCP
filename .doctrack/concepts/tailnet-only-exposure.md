---
type: concept
related_features:
  - "[[features/hub-runtime]]"
  - "[[features/companion-ingest]]"
  - "[[features/mcp-server]]"
  - "[[features/matrix-source]]"
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/concept
  - doctrack/status/active
  - doctrack/audience/agent
aliases:
  - "Tailnet-Only Exposure"
summary: "The hub listens on loopback only, and tailscale serve publishes it to the tailnet as HTTPS at the VM's MagicDNS name."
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
    C --> Matrix[matrix-source]
    class C,Runtime,Ingest,Mcp,Matrix internal-link;
```

- [[features/hub-runtime|Hub Runtime]] — binds loopback and warns on any non-loopback, non-Tailscale address; the systemd unit binds loopback.
- [[features/companion-ingest|Companion Ingest]] — the iPhone posts HTTPS over the tailnet, so no App Transport Security exception is needed.
- [[features/mcp-server|MCP Server]] — Claude Code, Claude Desktop and other MCP clients reach it from machines in the tailnet.
- [[features/matrix-source|Matrix Source]] connects out to the homeserver. It refuses plain HTTP unless the address is loopback or a Tailscale address.

## Consequences
claude.ai and the Claude mobile apps reach custom connectors from Anthropic's servers, which are outside the tailnet. Supporting them would need a public endpoint (Funnel) with OAuth. The user has ruled that out for now: first confirm that messages are collected properly. The hub may later move off the home network, for example to Fly, to limit the blast radius.

## Key decisions
- [[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]]
- [[decisions/serve-mcp-over-http-with-separate-tokens|Serve MCP over HTTP with Separate Tokens]]
- [[decisions/publish-with-tailscale-serve|Publish with Tailscale Serve]]
