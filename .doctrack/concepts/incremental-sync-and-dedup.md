---
type: concept
related_features:
  - "[[features/message-store]]"
  - "[[features/companion-ingest]]"
  - "[[features/matrix-source]]"
last_updated: "2026-12-26"
status: active
tags:
  - doctrack/type/concept
  - doctrack/status/active
  - doctrack/audience/agent
aliases:
  - "Incremental Sync and Dedup"
summary: "Writers can resend safely because inserts are idempotent, and reads resume from cursors in the state table."
---
# Incremental Sync and Dedup

## What it is
Every writer can safely send again. The store's unique key (source plus external id) plus insert-or-ignore makes inserts idempotent, and cursors in the state table make reads incremental.

## Where it appears

```mermaid
graph LR
    C[incremental-sync-and-dedup] --> Store[message-store]
    C --> Ingest[companion-ingest]
    C --> Matrix[matrix-source]
    class C,Store,Ingest,Matrix internal-link;
```

- [[features/companion-ingest|Companion Ingest]] — uses the device's external id when given (the iPhone app should always send one and retry with it), else `contentId` over network, kind, chat, sender, body and the minute sent; ids are namespaced by network.
- [[features/matrix-source|Matrix Source]] uses the Matrix event id as the external id. It saves the sync position as `matrix.next_batch`, so a restart resumes where it stopped.
- [[features/message-store|Message Store]] keeps one read cursor (`list_new_messages` then `mark_read`) in the state table, clamped to the highest stored id. All MCP clients share it.

## Trade-off
Two identical messages from the same sender in the same minute, posted without device ids, collapse into one.
