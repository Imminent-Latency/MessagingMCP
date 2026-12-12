---
feature: imessage-source
type: component
files:
  - hub/src/sources/contacts.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/component
  - doctrack/status/active
  - doctrack/audience/agent
---
# Contacts Resolver

## Responsibility
Maps phone numbers and emails to display names using the macOS Contacts databases, so messages show names instead of raw handles.

## Internal Logic
- Reads the top-level Contacts database and each one under its Sources folder, read-only.
- Joins the record table with the phone-number and email tables; uses first plus last name, else the organisation.
- `normaliseHandle` lower-cases emails and compares phone numbers on their last 10 digits, so formatted and bare numbers match.
- Any unreadable file or different schema is skipped silently; names are optional.

## Key Symbols
- `loadContactNames`, `normaliseHandle`

## Relationships
- **Parent feature**: [[features/imessage-source|iMessage Source]]
- **Used by**: [[components/imessage-source/chatdb-reader|chat.db Reader]]

## Known gaps
The last-10-digits rule can collide across country codes. Table names follow the AddressBook-v22 layout and are unverified on current macOS.
