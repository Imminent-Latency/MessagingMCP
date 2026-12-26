# Capturing all phone notifications (design, not built)

Status: design, 12 December 2026 (routes researched further on 13 December). Nothing is built or
tried on a device. The app's "Forward notification" action below does not exist yet: the IosMessagingHub
skeleton has a "Forward Message to Hub" action, which calls an MCP tool the hub does not have. The iOS
facts come from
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
   notification text is not sent anywhere for sorting. Liam chose this. Which model is still open. It records a
   confidence, and low-confidence items stay "routine".
5. **Feedback:** reclassifying an item in the phone app updates the overrides, so the rules improve.

One-time codes are tagged important, but **redacted after a short time** (for example 10 minutes) and
never returned in full by default, so a stored login code can't leak through an agent later.

**Open point (26 December 2026):** the existing tools, including search, read the same table. Redaction would
have to cover every tool from the moment a code arrives, and keep codes out of the search index.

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

**Retention** (agreed): marketing kept for 30 days, routine for 1 year, important indefinitely.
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

## All routes checked (13 December 2026)

Liam asked why the app can't see what a Bluetooth relay sees, whether Screen Time could help, and
what other routes exist.

**Why the app can't see notifications but a Bluetooth relay can.** iOS keeps each app's data away
from every other app, and notifications count as the sending app's data. Apple made one deliberate
exception: notifications are shared with Bluetooth accessories (watches, car systems), and Liam
allows that once per accessory with the "Share System Notifications" switch.

An app on the iPhone cannot use that door itself, not even by connecting to its own phone. An Apple
engineer has said iOS apps can neither offer nor consume ANCS, by design, and iOS hides its own
system services from apps' Bluetooth scans. The accessory has to be a separate device.

| Route | What it captures | Limits | Effort | Risk |
|---|---|---|---|---|
| **iOS 27 Shortcuts "Notification" automation** | Title, subtitle and body for apps Liam picks | Liam is on the iOS 27 developer beta, so it exists now but may change before release. Apps are picked one by one. Best-effort (one report: 7 of 10 delivered). | Low | None: it's his own automation, and the app's "Forward notification" action is an ordinary App Intent |
| **ANCS relay** (Raspberry Pi, or a Bluetooth dongle on the Proxmox box) | Every notification shown, with app id and Apple category | Bluetooth range only, so at home. Catches up on reconnect from what is still in Notification Center. | Medium | None; this is the supported accessory route |
| **Mac relay** ("iPhone notifications on Mac", set up with iPhone Mirroring, macOS 15 or later) | Apple says the Mac gets the iPhone's notifications **even when the phone is not nearby**, controlled per app with "Show on Mac". A small Mac program could read the Mac's Notification Center database and forward each entry. | Needs an always-on Mac, plus Full Disk Access for the reader. **Unverified** whether iPhone notifications are stored in that database. Undocumented format that macOS updates may change. Not available in the EU. | Medium | No account risk; a personal tool, not for the App Store |
| **Screen Time APIs** (FamilyControls, DeviceActivity, ManagedSettings, DeviceActivityReport) | Usage only: time per app, pickups, possibly notification counts. Apps appear as opaque tokens. **No notification content.** | The report extension is sandboxed with no network and no shared storage; Apple says data cannot leave it, by design. Only threshold events reach the app. | — | **Not usable** for capture |
| **Apple Watch** | The watch receives iPhone notifications | Watch apps only see their own notifications | — | Not usable |
| **Focus filters, Live Activities** | Change or show the app's own content | Only the app's own content | — | Not usable |
| **MDM or supervised device** | Can manage notification settings | No access to notification content | — | Not usable |
| **Accessibility** | — | iOS has no API for one app to read the screen or other apps (unlike Android) | — | Not usable |
| **iCloud** | — | Notifications are not synced through iCloud | — | Not usable (the Mac relay uses Continuity, not iCloud) |
| **Second device (Android)** | Android apps can read all notifications on that Android phone | Only for apps on that phone, not the iPhone's; the bridges already cover the chat apps | High | Low value |
| **Email** | Many services email the same updates (orders, banks, travel) | Not phone notifications, but overlapping content; could come in through an email connector | Low | Optional complement |
| **iOS 27 Apple Intelligence extensions / system MCP** | Blogs report iOS 27 lets users pick a third-party AI (including Claude) for Siri, and adds system-wide MCP | **Unknown** whether any notification content reaches that provider | — | Watch item, not a route yet |

**Conclusion:** three routes can capture content.

1. **Shortcuts automation:** now, everywhere.
2. **ANCS relay:** home, complete.
3. **Mac relay:** everywhere, all apps, if the database check works out.

Everything else either sees no content or keeps it locked on the device.

## Decisions (13 December 2026)

1. Liam's iPhone is on the **iOS 27 developer beta**, so the Shortcuts route is available.
2. **Start with the Shortcuts automation.** Add the ANCS relay later, and only if the hub shows gaps.
   Leave the Mac relay for later.
3. Retention and one-time-code redaction as proposed: **agreed**.
4. A **small local classifier** on the hub: **agreed**.

## Open questions for Liam

None for capture right now. The ANCS relay and the Mac relay come back only if the Shortcuts route
shows gaps.
