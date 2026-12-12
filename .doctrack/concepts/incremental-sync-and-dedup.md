---
type: concept
related_features:
  - message-store
  - imessage-source
  - companion-ingest
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/concept
  - doctrack/status/active
  - doctrack/audience/agent
---
# Incremental Sync and Dedup

## What it is
Every writer can safely run again. The store's unique key (source plus external id) plus insert-or-ignore makes inserts idempotent, and cursors in the state table make reads incremental.

## Where it appears

```mermaid
graph LR
    C[incremental-sync-and-dedup] --> Store[message-store]
    C --> Imessage[imessage-source]
    C --> Ingest[companion-ingest]
    class C,Store,Imessage,Ingest internal-link;
```

- [[features/imessage-source|iMessage Source]] — external id is the Messages GUID; the last ROWID cursor is saved after each batch, so an interrupted sync resumes without loss or duplicates.
- [[features/companion-ingest|Companion Ingest]] — uses the device's id if given, else `contentId` over network, kind, chat, sender, body and the minute sent; ids are namespaced by network.
- [[features/message-store|Message Store]] — Claude's read cursor (`list_new_messages` then `mark_read`) is another cursor in the same table, clamped to the highest stored id.

## Trade-off
Two genuinely identical messages from the same sender in the same minute, posted without device ids, collapse into one.
