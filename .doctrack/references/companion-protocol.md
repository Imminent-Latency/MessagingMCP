---
type: reference
original_path: docs/companion-protocol.md
files:
  - docs/companion-protocol.md
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/reference
  - doctrack/status/active
  - doctrack/audience/agent
---
# Companion Protocol Reference

Summary of `docs/companion-protocol.md`, the ingest API contract the iPhone app targets. The agent-facing contract is [[interfaces/companion-ingest-api|Companion Ingest API]].

## Overview

- **Endpoint**: health without auth; ingest with the ingest token, which can only post.
- **Transport**: plain HTTP to the VM's Tailscale name, encrypted by WireGuard; iOS needs an App Transport Security exception or HTTPS via Tailscale.
- **Payload**: one item or a batch of up to 200, under 1 MB; field table, notification mapping and an example.
- **Retries**: the app should assign an external id per item, queue while offline and retry with the same ids; duplicates count as success.
- **Refusals**: Signal networks are dropped and counted as blocked.
- **Errors**: what the app should do for 200, 400, 401, 413 and connection failures.
