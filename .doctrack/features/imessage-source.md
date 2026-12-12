---
feature: imessage-source
type: feature
doctrack_version: "4.0.0"
files:
  - hub/src/sources/imessage.ts
  - hub/src/sources/attributed-body.ts
  - hub/src/sources/contacts.ts
  - hub/test/imessage.test.ts
  - hub/test/fixtures.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/feature
  - doctrack/status/active
  - doctrack/audience/agent
---
# iMessage Source

## Purpose
Copies iMessage, SMS and RCS messages from Messages.app's database on the Mac into the [[features/message-store|Message Store]], incrementally and read-only. SMS appears only if Text Message Forwarding is on for the paired iPhone.

## Architecture

```mermaid
flowchart TD
    ChatDb[Messages database] -->|read-only SELECT| Reader[chatdb-reader]
    Reader -->|blob| Decoder[attributed-body-decoder]
    Reader -->|handle| Contacts[contacts-resolver]
    Reader -->|insertMany| Store[message-store]
    class Reader,Decoder,Contacts,Store internal-link;
```

Reading the database requires Full Disk Access for whichever process runs the sync; see [[decisions/split-daemon-and-mcp-processes|Split Daemon and MCP Processes]].

## Key Files
- `hub/src/sources/imessage.ts` — incremental reader
- `hub/src/sources/attributed-body.ts` — typedstream text extraction
- `hub/src/sources/contacts.ts` — handle to name lookup
- `hub/test/imessage.test.ts`, `hub/test/fixtures.ts` — fixture chat.db and Contacts databases built to match the columns the reader uses

## Key Symbols
- Reader: `syncImessage`, `ImessageSyncResult`, `appleDateToUnixMs`, `networkFor`, `ChatDbRow`
- Decoder: `decodeAttributedBody`
- Contacts: `loadContactNames`, `normaliseHandle`
- Test fixtures: `createChatDb`, `addMessage` with `FixtureMessage`, `createAddressBook`, `attributedBody` (builds typedstream blobs), `appleNs`, `tempDir`

## Components
- [[components/imessage-source/chatdb-reader|chat.db Reader]]
- [[components/imessage-source/attributed-body-decoder|attributedBody Decoder]]
- [[components/imessage-source/contacts-resolver|Contacts Resolver]]

## Dependencies
- **Concepts**: [[concepts/incremental-sync-and-dedup|Incremental Sync and Dedup]]
- **Decisions**: [[decisions/convert-apple-dates-in-sql|Convert Apple Dates in SQL]]
- **Interfaces**: [[interfaces/store-schema|Store Schema]]

## Known gaps
Not yet run against a real macOS chat.db or Contacts database; schema assumptions come from public tools, not Apple documentation.
