---
type: guide
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/guide
  - doctrack/status/active
  - doctrack/audience/human
aliases:
  - "Testing Guide"
summary: "How to run the tests, what each suite covers and what no test covers."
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
- Hub server: auth, batching, retry dedup, Signal blocking, malformed and oversized payloads, timestamp parsing, MCP over HTTP end to end, separation of ingest and MCP tokens, device taken from the token, revocation, Tailscale address detection.
- Config: per-device token create, list, rotate and revoke, file modes, device-name validation.
- Matrix: a fake homeserver covers bridged-room filtering, resuming, backfill limits, the network allowlist, encrypted rooms, retries, login and session file mode, settings and content mapping.
- MCP: exact tool list and annotations, and end-to-end tool calls over an in-memory transport.

## Not covered
No automated test covers the systemd unit or the VM setup steps. They were run once by hand on a Debian 13 VM on 2026-12-14 (see `docs/vm-setup.md`). No test runs the Matrix source against a real homeserver.
