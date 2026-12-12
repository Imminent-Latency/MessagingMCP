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
- **Open decisions**: homeserver, server name, separate VM, order of networks, backfill depth, dropping phone captures for bridged networks, client versus appservice.

Related: [[concepts/read-only-by-default|Read-Only by Default]], [[decisions/drop-signal-at-ingest|Drop Signal at Ingest]].
