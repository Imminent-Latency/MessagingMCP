---
type: reference
original_path: docs/bridges-plan.md
files:
  - docs/bridges-plan.md
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/reference
  - doctrack/status/active
  - doctrack/audience/agent
---
# Bridges Plan Reference

Summary of `docs/bridges-plan.md`: the hub route of [[references/sending-design|Sending Design]], using self-hosted mautrix bridges on Liam's own Matrix homeserver with no Beeper account. **Not built.**

## Overview

- **Homeserver**: Synapse with PostgreSQL recommended over continuwuity, whose appservice support was still partial in 2026. Federation off; reachable only from the tailnet.
- **Bridges**: mautrix-whatsapp, mautrix-instagram, mautrix-meta (Messenger only), mautrix-linkedin, mautrix-discord. mautrix-gmessages needs an Android phone and does not apply. No Signal bridge.
- **Hub integration**: the hub logs in to Matrix as Liam, syncs bridged rooms (network taken from the `m.bridge` state event, Signal rooms ignored), and posts approved drafts into the room with the draft id as the transaction id.
- **Hosting**: a separate `bridges` VM at home, because cloud IPs get flagged more. About 2 vCPU, 4 GB RAM, 40 GB disk.
- **Risk**: Instagram and Messenger highest, LinkedIn high, WhatsApp medium, Discord medium-low.
- **Decided (12 Dec 2026)**: Synapse with PostgreSQL; server name liamt.dev (permanent once chosen); a separate bridges VM; Discord first and LinkedIn last; a few days of backfill; keep phone notifications and link them as duplicates; skip Google Messages; the hub as a Matrix client; approvals on the phone only.

Related: [[references/notification-capture|Notification Capture]], [[concepts/read-only-by-default|Read-Only by Default]], [[decisions/drop-signal-at-ingest|Drop Signal at Ingest]].
