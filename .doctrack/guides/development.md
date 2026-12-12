---
type: guide
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/guide
  - doctrack/status/active
  - doctrack/audience/human
---
# Development Guide

## 1. Requirements
Node 22.13 or later (for the built-in SQLite module). No native build tools are needed.

## 2. Install and build

```bash
cd hub
npm install
npm run build
```

The TypeScript build writes to the dist folder; tests are compiled alongside the sources.

## 3. Run the tests
See [[guides/testing|Testing Guide]].

## 4. Run locally without a Mac
Point the hub at a scratch folder so nothing touches your real data:

```bash
export MESSAGINGMCP_HOME=$(mktemp -d)
node dist/src/cli.js daemon --no-imessage --ingest --port 18765
```

Post a test item with the token from the token command, then read it back with any MCP client running the mcp command.

## 5. Keep the vault current
After changing code, run doctrack impact on the changed file, update the notes it lists, and run doctrack validate. See AGENTS.md.
