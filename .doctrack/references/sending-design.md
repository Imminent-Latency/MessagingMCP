---
type: reference
original_path: docs/sending-design.md
files:
  - docs/sending-design.md
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/reference
  - doctrack/status/active
  - doctrack/audience/agent
---
# Sending Design Reference

Summary of `docs/sending-design.md`, a proposal for two-way messaging. **Not built.** Until it is, [[decisions/ship-read-only-first|Ship Read-Only First]] stands.

## Overview

- **Flow**: Claude drafts a reply through a separate drafts connector; the hub stores it in an outbox; Liam approves that exact text in the iPhone app (Face ID, hash-bound); then the message is delivered by the phone route or the hub route.
- **Phone route** (official iOS, no account risk): the Messages compose sheet for iMessage and SMS, the `wa.me` link for one-to-one WhatsApp, and copy-and-open for the other apps.
- **Hub route** (optional connectors): official APIs where they fit (Discord bot, Instagram professional account), otherwise Beeper or mautrix bridges, which risk the account.
- **Limits**: no in-place replies to notification captures on iOS; no iMessage sending on the VM without a Mac.
- **Scopes**: the MCP token stays read-only; a new drafts token can only draft; device tokens gain outbox approve and reject; nothing Claude holds can approve.
- **Open decisions**: build the phone route first; a separate drafts token; device tokens as approvers; push or poll; which bridges, if any; whether to add a web approval page. See [[concepts/read-only-by-default|Read-Only by Default]].
