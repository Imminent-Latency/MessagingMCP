---
feature: imessage-source
type: component
files:
  - hub/src/sources/imessage.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/component
  - doctrack/status/active
  - doctrack/audience/agent
---
# chat.db Reader

## Responsibility
Reads new rows from the Messages database in ROWID order and turns them into store rows.

## Internal Logic

```mermaid
stateDiagram-v2
    [*] --> LoadCursor
    LoadCursor --> FetchBatch : last ROWID from state
    FetchBatch --> Normalise : rows found
    Normalise --> Insert : body, network, names, dates
    Insert --> SaveCursor
    SaveCursor --> FetchBatch : full batch
    SaveCursor --> [*] : short batch
    FetchBatch --> [*] : no rows
```

- Opens the database with readOnly set; never writes to it.
- Joins message, handle, chat_message_join and chat; skips tapbacks and edits (non-zero associated_message_type) and group events (non-zero item_type).
- Text comes from the text column, else from the [[components/imessage-source/attributed-body-decoder|attributedBody Decoder]]; the object-replacement character is stripped and attachments are marked.
- `networkFor` maps the service column to a network: SMS, RCS, otherwise iMessage. Rows are typed as `ChatDbRow`.
- Dates are converted inside the query ([[decisions/convert-apple-dates-in-sql|Convert Apple Dates in SQL]]).
- Batches of 500 by default; the cursor is saved after each batch.

## Key Symbols
- `syncImessage`, `ImessageSyncResult`, `appleDateToUnixMs`, `DATE_MS_SINCE_2001`, `APPLE_EPOCH_MS`, `CURSOR_KEY`

## Relationships
- **Parent feature**: [[features/imessage-source|iMessage Source]]
- **Writes through**: [[interfaces/store-schema|Store Schema]]
