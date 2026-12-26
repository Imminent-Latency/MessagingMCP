---
type: decision
status: deprecated
date: "2026-12-12"
related_features:
  - "[[features/message-store]]"
last_updated: "2026-12-12"
tags:
  - doctrack/type/decision
  - doctrack/status/deprecated
  - doctrack/audience/agent
aliases:
  - "Decision: Convert Apple Dates in SQL"
summary: "The reader converted dates to milliseconds inside SQLite before they reached JavaScript."
---
# Decision: Convert Apple Dates in SQL

## Status
**Superseded by [[decisions/host-hub-on-linux-vm|Host the Hub on a Linux VM]]** (code parked on the `claude/mac-hub` branch)

## Context
The Mac version's chat.db reader met nanosecond dates around 8e17, beyond the JavaScript safe-integer range; node:sqlite throws a RangeError reading them as numbers.

## Decision
The reader converted dates to milliseconds inside SQLite before they reached JavaScript.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| Read all integers as BigInt | Exact | Every integer column needs converting | More code for no benefit at millisecond precision |

## Consequences
Keep this in mind if the Mac source returns: any query on Apple date columns must convert in SQL.
