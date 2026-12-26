# Ingest API for the iPhone app (v1)

The IosMessagingHub iPhone app (and anything else that can see messages, such as a Shortcuts
automation) forwards messages and notifications to the hub with this API. This is the contract the
app should target.

**The app does not follow this contract yet.** As of 26 December 2026 the code in the IosMessagingHub
repository sends messages by calling an MCP tool named `ingest_message`. The hub has no such tool, and
a device's ingest token is refused on `/mcp`. The app must switch to `POST /v1/ingest` before it can
forward anything.

## Endpoint

| Method | Path | Auth | Response |
|---|---|---|---|
| `GET` | `/v1/health` | none | `{"ok":true}` |
| `POST` | `/v1/ingest` | `Authorization: Bearer <this device's ingest token>` | `{"accepted":n,"duplicates":n,"blocked":n}` |

Base URL: `https://hub.<tailnet>.ts.net`, the VM's MagicDNS name, served by `tailscale serve` with a
real certificate. The phone must be in the same tailnet. Because it is ordinary HTTPS, the app needs
no App Transport Security exception.

Each device has its own ingest token, created on the VM with `messagingmcp token ingest <device>`
(for example `liam-iphone`). It can only post; it cannot read anything back. Store it in the iOS
Keychain. The hub records every item with the name of the device whose token posted it, and a lost
phone is cut off with `messagingmcp token revoke <device>` without affecting other devices.

## Request body

Either one item, or `{"items": [ ... ]}` with 1 to 200 items. The whole request must be under 1 MB.
Send `Content-Type: application/json`.

| Field | Type | Required | Notes |
|---|---|---|---|
| `network` | string, 1–128 | yes | App or network id. Use the app's bundle id for notifications (`net.whatsapp.WhatsApp`, `com.burbn.instagram`, `com.linkedin.LinkedIn`, `com.hammerandchisel.discord`), or `sms` / `imessage` for Messages. Stored lower-cased. |
| `kind` | `"message"` or `"notification"` | no, default `message` | Use `notification` for notification previews, which may be truncated. |
| `external_id` | string, 1–256 | recommended | A stable id the app assigns, e.g. a UUID created when the item is captured. Retries with the same id are stored once. |
| `body` | string, ≤ 20,000 chars | no | Message text or notification body. |
| `sender` | string, ≤ 512 | no | Stable handle if known: phone number, email, username. |
| `sender_name` | string, ≤ 512 | no | Display name. |
| `chat_id` | string, ≤ 512 | no | Conversation id. Defaults to `sender`, then `sender_name`, then `network`. |
| `chat_name` | string, ≤ 512 | no | Group or thread name. |
| `sent_at` | ISO 8601 string, or Unix seconds or milliseconds | no | When it arrived on the phone. Defaults to when the hub receives it. A string the hub cannot parse is not an error: the hub uses the receipt time. |
| `device` | string, ≤ 128 | no, ignored | Accepted for compatibility. The hub takes the device name from the token, so the app need not send it. |

### Mapping a notification

iOS notifications carry an app id, a title, an optional subtitle and a body. Map them as:

| Notification | Field |
|---|---|
| app bundle id | `network` |
| title (usually the sender) | `sender_name` |
| subtitle (often the group or thread) | `chat_name`, and `chat_id` if nothing more stable exists |
| body | `body` |
| delivery time | `sent_at` |

### Example

```json
{
  "items": [
    {
      "external_id": "6F1C2E1A-6A0B-4B7E-9D59-2C7B2F0F5C11",
      "network": "net.whatsapp.WhatsApp",
      "kind": "notification",
      "sender_name": "Mum",
      "body": "Dinner on Sunday?",
      "sent_at": "2026-12-12T18:04:11Z"
    },
    {
      "external_id": "A0D7B8C4-1E44-4F0E-8E0B-0B6E0B8F7A22",
      "network": "sms",
      "sender": "+14155550123",
      "sender_name": "Sam",
      "body": "Running 10 min late",
      "sent_at": "2026-12-12T18:05:02Z"
    }
  ]
}
```

Response: `{"accepted":2,"duplicates":0,"blocked":0}`.

## Duplicates and retries

Items are unique per `network` plus `external_id`. Without an `external_id`, the hub derives one from
network, kind, chat, sender, body and the minute in `sent_at`, so a double-fired automation is stored
once, but two identical messages in the same minute would merge. The app should therefore always send
its own `external_id`, queue items while the hub is unreachable, and retry with the same ids. A retry
that was already stored comes back counted in `duplicates`, which is success.

## What the hub refuses

Items whose `network` contains `signal` or `org.whispersystems` are dropped and counted as `blocked`,
so Signal content never reaches the store even if the app forwards everything. The app should still
filter Signal out itself; the hub's filter is a backstop. More patterns can be added on the hub with
`MESSAGINGMCP_BLOCKLIST`.

## Errors

| Status | Meaning | App should |
|---|---|---|
| 200 | Stored (or duplicate, or blocked) | Drop the items from its queue |
| 400 | Not JSON or does not match the schema; `issues` lists the first problems | Drop and log; retrying will not help |
| 401 | Missing, wrong or revoked token | Stop and ask the user to re-pair |
| 413 | Request over 1 MB | Split the batch |
| 5xx or no connection | Hub down or phone off the tailnet | Keep queued, retry with backoff |

## Notes for the iPhone app

- **HTTPS:** use the `https://hub.<tailnet>.ts.net` URL; no App Transport Security exception is
  needed. Requests only succeed while the phone is connected to the tailnet, so queue when they fail.
- **Pairing:** the hub URL and this device's ingest token can be entered by hand or scanned from a QR
  code; the hub does not generate one yet.
- **What iOS lets the app see:** iOS gives apps no access to other apps' notifications or to the
  Messages database. See docs/iphone-capture.md for the routes that do exist.
