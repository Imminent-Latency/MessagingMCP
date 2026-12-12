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

- **Purpose**: a hub on the user's Mac collects messages into a local SQLite store and serves them to Claude over MCP so Claude can act as a single point of contact for daily messages.
- **Scope of v0.1**: read-only. Claude can list, search and read; nothing can be sent. Sending is planned behind a draft-and-confirm step (see [[decisions/ship-read-only-first|Ship Read-Only First]]).
- **Sources today**: iMessage, SMS and RCS from the Messages database ([[features/imessage-source|iMessage Source]]) and anything a companion device posts ([[features/companion-ingest|Companion Ingest]]). Signal is excluded on purpose ([[decisions/drop-signal-at-ingest|Drop Signal at Ingest]]).
- **Setup**: build and test from the hub folder, run the daemon, grant Full Disk Access, register the MCP server with Claude Desktop or Claude Code. Procedures live in [[guides/deployment|Deployment Guide]] and [[guides/development|Development Guide]].
- **Tools and configuration**: the tool table mirrors [[interfaces/mcp-tool-surface|MCP Tool Surface]]; environment variables are handled by [[components/hub-runtime/configuration|Configuration]].
- **Status**: tested on Linux against fixture databases only; not yet run on a real Mac.
