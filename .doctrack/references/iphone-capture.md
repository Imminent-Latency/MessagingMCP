---
type: reference
original_path: docs/iphone-capture.md
files:
  - docs/iphone-capture.md
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/reference
  - doctrack/status/active
  - doctrack/audience/agent
---
# iPhone Capture Reference

Summary of `docs/iphone-capture.md`: what iOS allows and how the phone can feed the hub. None of it has been tested on a device.

## Overview

- **iOS limits**: no app can read other apps' notifications or the Messages database.
- **Shortcuts**: the "Message" personal automation (iOS 17+) can post incoming Messages-app messages to the hub with no code.
- **ANCS**: a Bluetooth LE accessory can subscribe to every notification the phone shows; the only route found for third-party app notifications. The VM cannot be that accessory.
- **Options**: (1) Shortcuts automation, (2) the IosMessagingHub app for pairing, App Intents, share extension and queueing, (3) an ANCS relay.
- **Open question**: which capture route the app builds first is undecided. See [[features/companion-ingest|Companion Ingest]].
