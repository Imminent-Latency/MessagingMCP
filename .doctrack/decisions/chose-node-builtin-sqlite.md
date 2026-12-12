---
type: decision
status: accepted
date: "2026-12-12"
related_features:
  - message-store
  - imessage-source
  - hub-runtime
last_updated: "2026-12-12"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
---
# Decision: Chose Node's Built-in SQLite

## Status
**Accepted**

## Context
The hub needs SQLite for its own store and to read Apple's databases. Native addons must compile for the user's exact Node and macOS.

## Decision
Use the built-in node:sqlite module (Node 22.13 or later), which ships SQLite with FTS5. The hub has no native dependencies.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| better-sqlite3 | Mature, fast, stable API | Native build per Node version | Extra install friction on the Mac |
| Python hub | Good SQLite support | Second runtime next to the MCP TypeScript SDK | One language is simpler |

## Consequences
node:sqlite is still flagged experimental, so scripts pass a flag to silence the warning. It refuses integers beyond the JavaScript safe range, which forced [[decisions/convert-apple-dates-in-sql|Convert Apple Dates in SQL]].
