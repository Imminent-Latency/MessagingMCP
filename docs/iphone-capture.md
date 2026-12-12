# Capturing what only the iPhone sees

The Mac reads iMessage, and SMS too if **Text Message Forwarding** is on
(iPhone: Settings > Apps > Messages > Text Message Forwarding). That covers most of what the
companion was meant for. This page covers the rest, and what iOS does and does not allow.
Nothing here has been tested on a device yet; treat the iOS details as things to verify.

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
  This is the only route found for other apps' notifications on an iPhone. Whether the Mac itself
  can act as the ANCS accessory has not been checked.

## Option 1: Shortcuts automation (no code)

Covers SMS and iMessage when the Mac is not signed in to Messages or forwarding is off.

1. On the Mac, start the hub with the endpoint on its Tailscale address:
   `messagingmcp daemon --ingest --host <mac-tailscale-ip>`. Install Tailscale on the iPhone too.
2. Get the token: `messagingmcp token`.
3. On the iPhone, open Shortcuts > Automation > New Automation > **Message**. Choose the senders or
   text to match (check whether your iOS version allows "any sender"), and set it to
   **Run Immediately**.
4. Add the action **Get Contents of URL**:
   - URL: `http://<mac-tailscale-ip>:8765/v1/ingest`
   - Method: POST
   - Headers: `Authorization` = `Bearer <token>`
   - Request Body: JSON, with fields `network` = `sms`, `sender` = Shortcut Input's sender,
     `body` = Shortcut Input's content (the exact variable names in the Shortcuts editor need
     checking on a device).
5. Send yourself a test message and confirm `list_sources` in Claude shows it.

Keep the token out of shared or synced shortcuts.

## Option 2: native companion app

A SwiftUI app adds value over Option 1 only if it does one of these:

- **Pairing and settings:** scan a QR code from the Mac with the hub address and token, store the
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
