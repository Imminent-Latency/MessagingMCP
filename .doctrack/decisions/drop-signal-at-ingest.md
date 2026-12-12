---
type: decision
status: accepted
date: "2026-12-12"
related_features:
  - companion-ingest
last_updated: "2026-12-12"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
---
# Decision: Drop Signal at Ingest

## Status
**Accepted**

## Context
The user excluded Signal deliberately to preserve its end-to-end encryption. An iPhone app or notification relay that forwards everything could still carry Signal previews.

## Decision
The ingest endpoint drops any item whose network contains signal or org.whispersystems, counts it as blocked, and never stores it. Users can extend the list but not remove the defaults. The iPhone app should filter too; the hub is the backstop.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| Rely on the app to filter | No hub logic | One misconfigured app leaks Signal content | Hub is the single choke point |
| Allow opt-in Signal | Flexible | Contradicts the user's explicit choice | Not wanted |

## Consequences
Substring matching is coarse: any network label containing signal is dropped.
