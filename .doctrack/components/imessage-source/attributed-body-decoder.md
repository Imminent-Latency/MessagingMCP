---
feature: imessage-source
type: component
files:
  - hub/src/sources/attributed-body.ts
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/component
  - doctrack/status/active
  - doctrack/audience/agent
---
# attributedBody Decoder

## Responsibility
Extracts plain text from the archived NSAttributedString that recent macOS versions store instead of the text column.

## Internal Logic

```mermaid
flowchart TD
    Find[find NSString class name] --> Plus[find plus type tag within 16 bytes]
    Plus --> Len{length byte}
    Len -->|below 0x80| Short[one-byte length]
    Len -->|0x81| U16[uint16 LE follows]
    Len -->|0x82| U32[uint32 LE follows]
    Short --> Slice[slice UTF-8 bytes]
    U16 --> Slice
    U32 --> Slice
```

Treating the length as a single byte truncates messages longer than 127 bytes, a bug reported in other iMessage tools. Bounds are checked at every step so a truncated blob returns null instead of reading past the end.

## Key Symbols
- `decodeAttributedBody`

## Relationships
- **Parent feature**: [[features/imessage-source|iMessage Source]]
- **Used by**: [[components/imessage-source/chatdb-reader|chat.db Reader]]
