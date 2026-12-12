---
type: guide
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/guide
  - doctrack/status/active
  - doctrack/audience/human
---
# Deployment Guide (Proxmox VM)

The full walkthrough is docs/vm-setup.md ([[references/vm-setup|VM Setup]]). In short:

## 1. Prepare the VM
A small Debian or Ubuntu VM with Node 22.13+ and Tailscale, named so MagicDNS resolves it (for example `hub`).

## 2. Install
Clone the repository to the opt folder, run npm ci and npm run build in the hub folder, and create a system user for the service.

## 3. Run as a service
Write the Tailscale IP and port to the service environment file, install the unit from the deploy folder, and enable it. Watch it with journalctl.

## 4. Hand out tokens
The ingest token goes into the iPhone app; the MCP token goes into Claude.

## 5. Connect Claude
Claude Code adds the HTTP endpoint with an Authorization header. Claude Desktop uses the mcp-remote bridge with a header file. claude.ai and mobile are not supported while the hub stays tailnet-only ([[concepts/tailnet-only-exposure|Tailnet-Only Exposure]]).

## 6. Check it
The health route returns ok; a test post appears in list_new_messages.
