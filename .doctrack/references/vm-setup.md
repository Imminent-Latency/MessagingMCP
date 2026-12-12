---
type: reference
original_path: docs/vm-setup.md
files:
  - docs/vm-setup.md
  - deploy/systemd/messagingmcp.service
last_updated: "2026-12-12"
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
- **Install**: clone to the opt folder, build, create a system user, install the systemd unit with the Tailscale IP and port in its environment file.
- **Tokens**: ingest for the phone, MCP for Claude; rotate by deleting the file and restarting.
- **Claude**: Claude Code over HTTP with a header; Claude Desktop through mcp-remote with a header file; claude.ai and mobile not supported while tailnet-only.
- **Untested**: none of the steps have been run on the real VM. Procedure summary in [[guides/deployment|Deployment Guide]].
