---
type: reference
original_path: docs/vm-setup.md
files:
  - docs/vm-setup.md
  - deploy/systemd/messagingmcp.service
last_updated: "2026-12-14"
status: active
tags:
  - doctrack/type/reference
  - doctrack/status/active
  - doctrack/audience/agent
---
# VM Setup Reference

Summary of `docs/vm-setup.md`, the step-by-step deployment on the user's Proxmox server.

## Overview

- **VM**: small Debian or Ubuntu VM, backed up by Proxmox; Node 22.13+ and Tailscale.
- **Install**: clone the `main` branch (the repo default branch is still `claude/mac-hub`) to the opt folder, build, create a system user, install the systemd unit (loopback, port 8765), publish it with `tailscale serve` over HTTPS (needs MagicDNS and HTTPS certificates; the name appears in public certificate logs).
- **Tokens**: one ingest token per device (create, list, rotate, revoke without a restart); one MCP token for Claude.
- **Claude**: Claude Code over HTTPS with a header; Claude Desktop through mcp-remote with a header file; claude.ai and mobile not supported for now (no Funnel or OAuth until collection is proven; the hub may later move off the home network, e.g. to Fly).
- **Untested**: none of the steps have been run on the real VM. Procedure summary in [[guides/deployment|Deployment Guide]].
