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
- **Recommendation**: use both. The automation calls the companion app's "Forward notification" action; a Raspberry Pi or a USB dongle on the Proxmox box acts as the ANCS relay. The hub deduplicates.
- **Tagging**: a service registry maps bundle ids to names and categories; Liam can override entries.
- **Classification**: important, routine or marketing. Liam's overrides come first, then app defaults, then content rules, then an optional classifier running locally on the hub. One-time codes are redacted after a short time.
- **Storage**: additive columns on the messages table (app_name, service_category, classification, classified_by, confidence, duplicate_of, capture_route), with retention depending on the class.
- **MCP**: new read tools list_notifications, notification_digest and list_apps; overrides can be changed only from the phone app.
- Duplicates of bridged messages are linked ([[references/bridges-plan|Bridges Plan]]). Contract changes are additive ([[interfaces/companion-ingest-api|Companion Ingest API]]). Signal is dropped ([[decisions/drop-signal-at-ingest|Drop Signal at Ingest]]).
