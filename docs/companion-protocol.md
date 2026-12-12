# Companion ingest protocol (v1)

Any device that can see messages or notifications the Mac cannot read itself posts them to the hub
over HTTP. This is the contract the iPhone companion, a Shortcuts automation or a notification relay
must follow.

## Endpoint

The hub serves it only when the daemon runs with `--ingest`:

```
messagingmcp daemon --ingest --host <address> --port 8765
```

| Method | Path | Auth | Response |
|---|---|---|---|
| `GET` | `/v1/health` | none | `{"ok":true}` |
| `POST` | `/v1/ingest` | `Authorization: Bearer <token>` | `{"accepted":n,"duplicates":n,"blocked":n}` |

Print the token with `messagingmcp token`. It is created on first use and stored in the hub's data
folder with mode 600. Set `MESSAGINGMCP_INGEST_TOKEN` to override it.

By default the endpoint binds to `127.0.0.1`, which the iPhone cannot reach. To accept posts from the
phone, bind it to the Mac's Tailscale address (traffic then travels inside WireGuard). Do not bind it
to `0.0.0.0` on an untrusted network: the endpoint is plain HTTP, so anyone on the network could read
message content in transit, though without the token they cannot write.

## Payload

Send either a single item or `{"items": [ ... ]}` with up to 200 items. The whole request must be
under 1 MB.

| Field | Required | Notes |
|---|---|---|
| `network` | yes | Network or app id: `sms`, `imessage`, `whatsapp`, or a bundle id such as `com.linkedin.LinkedIn`. Stored lower-cased. |
| `kind` | no | `message` (default) or `notification`. Use `notification` for previews, which may be truncated. |
| `body` | no | Message text, up to 20,000 characters. |
| `sender` | no | Stable handle: phone number, email or username. |
| `sender_name` | no | Display name. |
| `chat_id` | no | Conversation id. Defaults to `sender`, then `sender_name`, then `network`. |
| `chat_name` | no | Group or thread name. |
| `sent_at` | no | ISO 8601 string, or Unix time in seconds or milliseconds. Defaults to the time the hub receives it. |
| `external_id` | no | The device's own id for the item. Without one, the hub derives an id from network, kind, chat, sender, body and the minute it was sent, so a retry or a double-fired automation is stored once. |
| `device` | no | Name of the sending device, for your own records. |

Example:

```json
{
  "network": "sms",
  "sender": "+14155550123",
  "sender_name": "Sam",
  "body": "Can you call me after 5?",
  "sent_at": "2026-12-12T17:02:00Z"
}
```

## What the hub refuses

Items whose `network` contains `signal` or `org.whispersystems` are dropped and counted as `blocked`,
so Signal content never reaches the store even if a relay forwards everything. Add more patterns with
`MESSAGINGMCP_BLOCKLIST` (comma separated, matched as case-insensitive substrings).

## Errors

| Status | Meaning |
|---|---|
| 400 | Body is not JSON or does not match the schema; `issues` lists the first problems. |
| 401 | Missing or wrong token. |
| 413 | Request larger than 1 MB. |
| 404 / 405 | Wrong path or method. |
