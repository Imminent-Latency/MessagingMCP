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

- **Flow**: Claude drafts a reply through a separate drafts connector; the hub stores it in an outbox; Liam approves that exact text in the iPhone app (Face ID, hash-bound); then the message is delivered by the phone route or the hub route. Approval is signed with a Secure Enclave key, not with the device token. Each network has an approval level: Face ID (the default), tap, or no phone approval (Liam's assistant app confirms instead, and the drafts token sends directly). The hub enforces the level, and changing it needs a Face ID signature. Bridged networks send from the server; iMessage and SMS always need a tap in iOS's compose sheet. Sends at the no-approval level rely on rate limits, an audit log and fast revocation of the drafts token.
- **Phone route** (official iOS, no account risk): the Messages compose sheet for iMessage and SMS, the `wa.me` link for one-to-one WhatsApp, and copy-and-open for the other apps.
- **Hub route** (optional connectors): official APIs where they fit (Discord bot, Instagram professional account), otherwise self-hosted mautrix bridges, which risk the account ([[references/bridges-plan|Bridges Plan]]). Beeper is dropped.
- **Limits**: no in-place replies to notification captures on iOS; no iMessage sending on the VM without a Mac.
- **Scopes**: the MCP token stays read-only; a new drafts token drafts, and sends directly where a network's level is no phone approval; device tokens may list drafts and report results; per-phone approval keys sign approvals; nothing Claude holds can approve.
- **Decided (12 Dec 2026)**: phone route as the baseline; a separate drafts token; an approval key; APNs push; explore bridges first. Approving on the phone only is assumed, not confirmed. See [[concepts/read-only-by-default|Read-Only by Default]].
