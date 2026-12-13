---
type: reference
original_path: README.md
files:
  - README.md
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/reference
  - doctrack/status/active
  - doctrack/audience/agent
---
# README Reference

Summary of `README.md`, the human entry point for the repository.

## Overview

- **Purpose**: a hub on a Linux VM in the user's tailnet receives messages and notifications from the IosMessagingHub iPhone app and serves them to Claude over MCP.
- **Scope**: read-only towards every network; sending is planned as drafts the user confirms ([[decisions/ship-read-only-first|Ship Read-Only First]]).
- **Sources**: whatever the iPhone app or a Shortcuts automation posts ([[features/companion-ingest|Companion Ingest]]). Signal is excluded ([[decisions/drop-signal-at-ingest|Drop Signal at Ingest]]). The Mac version is parked on the `claude/mac-hub` branch ([[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]]).
- **Commands, tools, configuration**: mirror [[features/hub-runtime|Hub Runtime]], [[interfaces/mcp-tool-surface|MCP Tool Surface]] and [[components/hub-runtime/configuration|Configuration]].
- **Future (watch only)**: Personal Agent Protocol support if it becomes a standard.
- **Status**: tested on Linux, not yet deployed on the VM; the iPhone app does not exist yet.
