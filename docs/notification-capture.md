# Capturing all phone notifications (design, not built)

Status: design, 12 December 2026. Nothing is built or tried on a device. The iOS facts come from
Apple's WWDC 2026 material as reported by reviewers, plus third-party reports. Each item marked
"verify" needs a check on Liam's iPhone.

## Goal

Liam wants every notification on his phone captured, whatever app it comes from. Each one should be
tagged by service and sorted into important updates versus marketing or spam, so agents can surface
the important ones later. Signal stays out.

## What iOS allows (the short answer)

**An iPhone app cannot read other apps' notifications.** There is no API for it, and that has not
changed:

- A **Notification Service Extension** or **Notification Content Extension** only sees the app's own
  push notifications.
- `UNUserNotificationCenter` lists only the app's own notifications.

There are two routes that do work:

1. **Shortcuts "Notification" automation (iOS 27, new this year). The main route.**
   - **What it does:** runs a shortcut when a notification arrives from apps Liam picks, and passes
     the title, subtitle and body to the shortcut. One report says a single automation can cover
     several apps, and that it ran in the background and while the phone was locked (iOS 27.2).
   - **Limits:**
     - **iOS 27 only**; there is no such trigger on iOS 26 or earlier.
     - **Apps are picked one by one**; there is no "all apps" switch. New apps must be added by hand.
     - **Best-effort:** one developer counted 7 of 10 Instagram notifications.
     - **Filters were broken in an early beta.**
     - Whether the shortcut input says which app fired is unverified. If it doesn't, use one
       automation per app (or per group) with the app name filled in.
   - **What it passes to the hub:** the shortcut calls the companion app's "Forward notification"
     action (an App Intent). The app adds the token from the Keychain, queues while offline and posts
     to `/v1/ingest`. If the app isn't installed yet, the shortcut can call the URL directly.
2. **ANCS relay (any iOS version, complete while in Bluetooth range). The gap filler.**
   - A paired Bluetooth LE device subscribes to Apple Notification Center Service and receives every
     notification the phone shows. Each carries the app id, title, subtitle, message, date and an
     Apple category: social, email, news, business and finance, schedule, and so on.
   - On reconnect, it is sent the notifications still in Notification Center, so short absences are
     recovered.
   - Hardware options:
     - a Raspberry Pi at home running an open-source ANCS client (ancs4linux, or its Rust port
       ancs-client) that forwards to the hub;
     - a USB Bluetooth dongle passed through to a Proxmox VM, if the server is within Bluetooth range
       of where the phone usually is.
   - **Limits:** it only works near the device, normally at home. Whether ANCS sends message text
     when previews are hidden on the lock screen is unverified.

Not possible:

- replying to or dismissing other apps' notifications from the app (ANCS has only accept and decline
  actions);
- reading notification history from before capture started;
- capturing on a phone that is away from home, if only the ANCS relay is used.

**Recommendation: use both.**

- **Shortcuts automation** for coverage everywhere.
- **ANCS relay at home** to catch what Shortcuts misses.

The hub deduplicates by app, title, body and time. If Liam's phone is not on iOS 27, ANCS is the only
route.

## Data flow

```
iOS 27 Shortcuts automation ──▶ companion app "Forward notification" ──┐
ANCS relay (Pi or VM dongle) ───────────────────────────────────────────┼──▶ POST /v1/ingest ──▶ store
bridges (full messages, for bridged networks) ─────────────────────────┘        (kind=notification)
                                                                                     │
                                         tag by app ─▶ classify ─▶ link duplicates ─▶ MCP read tools
```

The ANCS relay gets its own device token, for example `home-ancs`. Signal (`org.whispersystems.signal`)
is left out of the automation and dropped by the relay, and the hub's blocklist drops it anyway.

## Tagging by app

- **Network** stays the app's bundle id, for example `com.amazon.Amazon`.
- **A service registry in the hub** maps each bundle id to:
  - a readable name (Amazon);
  - a service category: messaging, email, shopping, finance, travel, social, news, work, health,
    home, system or other.
- The registry ships with defaults for common apps. ANCS's own category fills the gap for unknown
  apps, and Liam can override any entry.
- Unknown apps show up in a "new apps" list so they can be named once.

## Important versus marketing or spam

A notification is classified **important**, **routine** or **marketing** (marketing includes spam).
Rules come first; a model only handles the rest.

1. **Liam's overrides win.** Per app, and optionally per sender or keyword ("Amazon: delivery updates
   important, deals marketing"). They are set from the phone app.
2. **App defaults:**
   - messaging and calendar apps are important;
   - bank security alerts are important;
   - shopping and news apps are routine.
3. **Content rules:**
   - one-time codes, security alerts, delivery problems, payments, bookings and messages from known
     contacts are important;
   - "sale", "% off", "deal", "limited time", "we miss you" and promo codes are marketing.
4. **Model, for what the rules leave undecided:** a small classifier run **on the hub VM**, so
   notification text is not sent anywhere for sorting. Which model is open. It records a
   confidence, and low-confidence items stay "routine".
5. **Feedback:** reclassifying an item in the phone app updates the overrides, so the rules improve.

One-time codes are tagged important, but **redacted after a short time** (for example 10 minutes) and
never returned in full by default, so a stored login code can't leak through an agent later.

## Storage

Notifications stay in the existing `messages` table (`kind = notification`), with new columns added
the usual additive way:

| Column | Meaning |
|---|---|
| `app_name` | Readable service name from the registry |
| `service_category` | messaging, shopping, finance, … |
| `classification` | important, routine or marketing |
| `classified_by` | rule, model or user |
| `confidence` | model confidence, if any |
| `duplicate_of` | id of the message this duplicates (a bridged message, or the same notification via the other route) |
| `capture_route` | shortcuts or ancs |

**Retention** (proposed): marketing kept for 30 days, routine for 1 year, important indefinitely.
One-time codes are redacted as above. Old items are purged by a daily job.

## MCP read surface for agents

These are read-only tools on the existing read-only MCP token:

| Tool | Returns |
|---|---|
| `list_notifications(since_id?, classification?, app?, service_category?, limit)` | Notifications, newest first. Defaults to important and routine, with duplicates hidden. |
| `notification_digest(hours=24)` | Counts by app and classification, plus the important items in full, for a morning briefing |
| `list_apps()` | Apps seen, with name, category, counts and whether each has an override |

Existing tools keep working: `search_messages` covers notifications, and `list_new_messages` gains a
filter to exclude notifications.

Changing overrides or the registry is **not** an MCP tool. It happens in the phone app, so an injected
instruction can't silence a category of alerts. Results carry the usual note that the content is
third-party text.

## Ingest contract changes (additive)

- **New optional fields:**
  - `capture_route` (`shortcuts` or `ancs`);
  - `subtitle`;
  - `ancs_category`;
  - `app_name`, the display name if the capture knows it.
- **Classification is done by the hub**, never by the sender.

## Open questions for Liam

1. Is his iPhone on iOS 27? That decides whether the Shortcuts route exists.
2. Add the ANCS relay at home, and on what: a Raspberry Pi, or a Bluetooth dongle on the Proxmox box?
3. Are the proposed retention periods right, and is redacting one-time codes after 10 minutes right?
4. A local classifier model on the hub, or rules only to start?
