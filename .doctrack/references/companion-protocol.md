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

Summary of `docs/companion-protocol.md`, the human-facing description of the ingest API. The agent-facing contract is [[interfaces/companion-ingest-api|Companion Ingest API]].

## Overview

- **Endpoint**: served by the daemon only with its ingest flag; `GET /v1/health` without auth and `POST /v1/ingest` with a bearer token.
- **Token**: printed by the `token` command, created on first use with mode 600.
- **Binding**: loopback by default. For an iPhone, bind to the Mac's Tailscale address; the endpoint is plain HTTP, so never bind it to all interfaces on an untrusted network.
- **Payload**: one item or a batch of up to 200, request under 1 MB, body up to 20,000 characters; field table and dedup rules are in the interface note.
- **Refusals**: anything whose network matches the blocklist is dropped and counted as blocked.
- **Errors**: 400 invalid, 401 bad token, 413 too large, 404/405 wrong path or method.
