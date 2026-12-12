---
type: decision
status: accepted
date: "2026-12-12"
related_features:
  - imessage-source
last_updated: "2026-12-12"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
---
# Decision: Convert Apple Dates in SQL

## Status
**Accepted**

## Context
Modern chat.db stores dates as nanoseconds since 2001-01-01, around 8e17, beyond the JavaScript safe-integer range. node:sqlite throws a RangeError when reading such values as numbers; tests caught this before any real Mac run, and it would have crashed every sync.

## Decision
The reader query converts the date to milliseconds since 2001 inside SQLite (dividing nanosecond values, multiplying second values) and adds the Apple epoch offset in JavaScript.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| Read all integers as BigInt | Exact | Every integer column becomes BigInt and needs converting | More code for no benefit at millisecond precision |
| Read the date column as text | Avoids overflow | String parsing per row | Less clear than doing the arithmetic in SQL |

## Consequences
`appleDateToUnixMs` remains as a tested helper for values already in JavaScript. Any new query touching Apple date columns must convert in SQL the same way.
