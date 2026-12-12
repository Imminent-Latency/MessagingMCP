# Capturing messages and notifications from the iPhone

The hub runs on a Linux VM, so the iPhone is now the only source: everything reaches the hub through
the ingest API in docs/companion-protocol.md. This page covers what iOS does and does not allow.
Nothing here has been tested on a device yet; treat the iOS details as things to verify.

(An earlier version read iMessage directly from a Mac's Messages database. It was removed for now
and is kept on the `claude/mac-hub` branch, to be brought back if a Mac source is wanted again.)

## What iOS allows

- **No app can read other apps' notifications or messages.** iOS has no equivalent of Android's
  notification listener, and the Messages database is sandboxed. An iPhone companion app therefore
  cannot scrape notifications from WhatsApp, Instagram, LinkedIn or anything else.
- **Shortcuts can react to incoming messages.** The personal automation trigger "Message" (iOS 17
  and later) fires when a message arrives in the Messages app and can run a shortcut without asking.
  That shortcut can post the message to the hub. It does not cover third-party apps.
- **Bluetooth accessories can receive every notification.** This is how smartwatches work: the
  Apple Notification Center Service (ANCS) lets a paired Bluetooth LE device subscribe to all
  notifications the phone shows, with app id, title and preview text. A small always-on device near
  the phone (Raspberry Pi, ESP32) could act as that accessory and relay notifications to the hub.
  This is the only route found for other apps' notifications on an iPhone. The VM cannot be the
  accessory, since it has no Bluetooth radio near the phone; whether a Mac could has not been checked.

## Option 1: Shortcuts automation (no code)

Covers SMS and iMessage. Useful before the app exists, or alongside it.

1. Set up the hub on the VM (docs/vm-setup.md) and install Tailscale on the iPhone.
2. On the VM, create a token for the phone: `messagingmcp token ingest liam-iphone`.
3. On the iPhone, open Shortcuts > Automation > New Automation > **Message**. Choose the senders or
   text to match (check whether your iOS version allows "any sender"), and set it to
   **Run Immediately**.
4. Add the action **Get Contents of URL**:
   - URL: `https://hub.<tailnet>.ts.net/v1/ingest` (the VM's MagicDNS name)
   - Method: POST
   - Headers: `Authorization` = `Bearer <token>`
   - Request Body: JSON, with fields `network` = `sms`, `sender` = Shortcut Input's sender,
     `body` = Shortcut Input's content (the exact variable names in the Shortcuts editor need
     checking on a device).
5. Send yourself a test message and confirm `list_sources` in Claude shows it.

Keep the token out of shared or synced shortcuts.

## Option 2: native companion app (IosMessagingHub)

A SwiftUI app adds value over Option 1 only if it does one of these:

- **Pairing and settings:** enter or scan a QR code with the hub address and token, store the
  token in the Keychain, and show whether the hub is reachable.
- **App Intents:** expose a "Send to Hub" action so Shortcuts automations call the app instead of
  holding the token in each shortcut.
- **Share extension:** forward a screenshot or text from any app to the hub by hand.
- **Queueing:** keep items when the hub is unreachable and retry later.

It still cannot read other apps' notifications on its own.

## Option 3: ANCS notification relay

A Bluetooth LE device that pairs with the iPhone as a notification accessory and posts each
notification to `/v1/ingest` with `kind: "notification"` and `network` set to the app's bundle id.
Notification previews are often truncated and may be hidden entirely if the app's preview setting is
off. Signal notifications would arrive too; the hub drops them by default (see the protocol doc).
