---
type: guide
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/guide
  - doctrack/status/active
  - doctrack/audience/human
aliases:
  - "Development Guide"
summary: "How to install, build, test and run the hub locally against a scratch folder."
---
# Development Guide

## 1. Requirements
Node 22.13 or later (for the built-in SQLite module). No native build tools are needed. Any OS works.

## 2. Install and build

```bash
cd hub
npm install
npm run build
```

The build clears the dist folder first, then compiles sources and tests.

## 3. Run the tests
See [[guides/testing|Testing Guide]].

## 4. Run locally
Point the hub at a scratch folder so nothing touches real data:

```bash
export MESSAGINGMCP_HOME=$(mktemp -d)
node dist/src/cli.js serve --port 18765
```

Create a device token with `token ingest dev`, post a test item with it, then read it back over HTTP MCP with the MCP token, or run the mcp command for stdio.

## 5. Keep the vault current
After changing code, run doctrack impact on the changed file, update the notes it lists, and run doctrack validate. See AGENTS.md.
