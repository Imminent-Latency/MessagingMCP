---
type: guide
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/guide
  - doctrack/status/active
  - doctrack/audience/human
aliases:
  - "Deployment Guide (Proxmox VM)"
summary: "Short version of the VM deployment: install, publish over Tailscale, hand out tokens, connect an MCP client."
---
# Deployment Guide (Proxmox VM)

The full walkthrough is docs/vm-setup.md ([[references/vm-setup|VM Setup]]). In short:

## 1. Prepare the VM
A small Debian or Ubuntu VM with Node 22.13+ and Tailscale, named so MagicDNS resolves it (for example `hub`).

## 2. Install
Clone the repository to the opt folder, run npm ci and npm run build in the hub folder, and create a system user for the service.

## 3. Run as a service
Install the unit from the deploy folder and enable it; it listens on 127.0.0.1:8765. Watch it with journalctl.

## 3b. Publish over HTTPS
Enable MagicDNS and HTTPS certificates for the tailnet, then run `tailscale serve --bg 8765`. The hub is then at `https://hub.<tailnet>.ts.net`, for tailnet devices only. Never use Funnel.

## 4. Hand out tokens
Create one ingest token per device with `token ingest <device>`. On the iPhone, put it in the Shortcuts automation described in `docs/iphone-capture.md`, because the IosMessagingHub app cannot post to this hub yet. Revoke a lost device with `token revoke <device>`. The MCP token goes into Claude or another MCP client.

## 5. Connect Claude or another agent
Any client that supports Streamable HTTP and a custom header can connect. Claude Code adds the HTTP endpoint with an Authorization header. Claude Desktop uses the mcp-remote bridge with a header file. claude.ai and mobile are not supported while the hub stays tailnet-only ([[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]).

## 6. Check it
The health route returns ok; a test post appears in list_new_messages.
