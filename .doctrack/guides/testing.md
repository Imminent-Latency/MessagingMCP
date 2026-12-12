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

This builds, then runs Node's test runner over the compiled test files.

## What the suites cover
- Store: dedup, search hardening against FTS syntax, cursors.
- iMessage: attributedBody decoding at the 127-byte and 65,535-byte length boundaries, Apple date conversion, handle normalisation, a full incremental sync against a fixture database that skips tapbacks and resolves Contacts names.
- Ingest: auth, batching, retry dedup, Signal blocking, malformed and oversized payloads, timestamp parsing.
- MCP: exact tool list and annotations, and end-to-end tool calls over an in-memory transport.

## Fixtures
The test fixtures module builds cut-down chat.db and Contacts databases matching only the columns the hub reads. They are not copies of Apple's full schema, so a first run on a real Mac is still required.
