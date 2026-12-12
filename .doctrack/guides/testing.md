---
type: guide
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/guide
  - doctrack/status/active
  - doctrack/audience/human
---
# Testing Guide

## Run everything

```bash
cd hub
npm test
```

This rebuilds from clean, then runs Node's test runner over the compiled test files.

## What the suites cover
- Store: dedup, search hardening against FTS syntax, cursors, upgrading a store created before the device column.
- Hub server: auth, batching, retry dedup, Signal blocking, malformed and oversized payloads, timestamp parsing, MCP over HTTP end to end, separation of the ingest and MCP tokens, Tailscale address detection.
- MCP: exact tool list and annotations, and end-to-end tool calls over an in-memory transport.

## Not covered
The systemd unit and the VM setup steps have not been run on the real Proxmox VM.
