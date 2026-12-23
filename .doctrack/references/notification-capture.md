---
type: reference
original_path: docs/notification-capture.md
files:
  - docs/notification-capture.md
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/reference
  - doctrack/status/active
  - doctrack/audience/agent
---
# Notification Capture Reference

Summary of `docs/notification-capture.md`: capturing every phone notification, tagging it by service and classifying it for agents. **Not built.**

## Overview

- **iOS facts**: no app can read other apps' notifications. The routes that work are the iOS 27 Shortcuts "Notification" automation (apps picked one by one, title, subtitle and body passed in, best-effort) and an ANCS relay over Bluetooth LE (complete, but only in range, e.g. at home).
- **Other routes (checked 13 Dec 2026)**: a Mac relay is possible (the Mac receives iPhone notifications even when the phone isn't nearby, but it's unverified whether they land in the TCC-protected Notification Center database). Screen Time, Apple Watch, Focus filters, Live Activities, MDM, accessibility and iCloud expose no notification content. An iPhone app cannot act as its own ANCS client.
- **Decided**: iOS 27 developer beta (so Shortcuts is available); retention and code redaction agreed; a small local classifier. Start with Shortcuts; add the ANCS relay later only if the hub shows gaps; the Mac relay is parked.
- **Recommendation**: use both. The automation calls the companion app's "Forward notification" action; a Raspberry Pi or a USB dongle on the Proxmox box acts as the ANCS relay. The hub deduplicates.
- **Tagging**: a service registry maps bundle ids to names and categories; Liam can override entries.
- **Classification**: important, routine or marketing. Liam's overrides come first, then app defaults, then content rules, then an optional classifier running locally on the hub. One-time codes are redacted after a short time.
- **Storage**: additive columns on the messages table (app_name, service_category, classification, classified_by, confidence, duplicate_of, capture_route), with retention depending on the class.
- **MCP**: new read tools list_notifications, notification_digest and list_apps; overrides can be changed only from the phone app.
- Duplicates of bridged messages are linked ([[references/bridges-plan|Bridges Plan]]). Contract changes are additive ([[interfaces/companion-ingest-api|Companion Ingest API]]). Signal is dropped ([[decisions/drop-signal-at-ingest|Drop Signal at Ingest]]).
