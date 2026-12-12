# Sending through the hub (design, not built)

Status: proposal for review, 12 December 2026. Nothing here is implemented yet, and the iOS details
have not been checked on a device.

## Goal and rules

Liam wants the hub to be two-way where a network allows it, accepting that some captures (iMessage,
notification mirrors) will be limited. The rules from the read-only version still hold:

1. **Nothing goes out without Liam confirming that exact message.** The hub enforces this, not Claude
   or the MCP client.
2. **Claude cannot approve.** No MCP token can approve, and no MCP tool does.
3. **The read-only MCP token stays read-only.** Drafting gets its own connector and token, so a
   digest or triage session can run with no outward capability at all.
4. **Signal stays out.** No Signal route, in or out.

## How a message goes out

```
Claude ──draft_reply──▶ hub outbox ──push / poll──▶ iPhone app: Liam reviews and approves (Face ID)
 (drafts token)         (pending)                        │
                                                         ├─▶ phone route: the app opens a prefilled
                                                         │   compose screen; Liam taps Send there
                                                         └─▶ hub route: the hub sends through a
                                                             connector (bridge or official API)
```

1. Claude calls `draft_reply` with a conversation from the store and the text. The hub checks the
   conversation exists, applies limits, and stores a **pending** draft. Claude gets back the draft
   id and a preview, and is told it needs Liam's approval.
2. The iPhone app gets the draft, by push notification or when it next opens, and shows the real
   recipient (from the store, not from Claude's text), the network, the route and the exact text.
3. Liam approves or rejects it, with Face ID. The approval names the draft id and a hash of the
   text, so a draft that changes after it is shown cannot be approved.
4. Delivery happens by one of two routes:
   - **Phone route:** the app opens the network's own compose screen with the text filled in, and
     Liam taps Send. The app reports the outcome (sent, cancelled or failed) where iOS tells it,
     and "handed off" where it doesn't.
   - **Hub route:** the hub sends through a connector and records the result.
5. Sent messages are stored as Liam's own messages in the conversation, so Claude sees them in
   context.

Drafts expire after 24 hours if nobody acts on them, and each one can be used only once.

## What each network can support

| Network | Phone route (official iOS, no account risk) | Hub route | Notes |
|---|---|---|---|
| iMessage, SMS, RCS | **Yes.** The Messages compose sheet (`MFMessageComposeViewController`), prefilled with recipients and text; Liam taps Send and the app learns sent/cancelled/failed. | **No** without a Mac. The parked Mac version could send through AppleScript. | iOS never lets an app send these silently, and the compose sheet is the confirmation. It probably cannot target an existing named group thread, only a set of recipients (verify). The app must be in the foreground. |
| WhatsApp | **Partly.** `wa.me/<number>?text=` opens the chat with the text filled in; Liam taps Send. One-to-one by phone number only; no delivery result. The share sheet reaches groups, but Liam picks the chat by hand. | **Risky.** Unofficial linked-device client (whatsmeow / mautrix-whatsapp, or Beeper). The official Cloud API works only for business numbers, not a personal one. | WhatsApp bans unofficial clients; see the research report. |
| Instagram DMs | **Weak.** Copy the text and open Instagram; Liam pastes it into the right chat. | **Official but narrow:** a Creator or Business account with the messaging API: one-to-one only, 24-hour reply window. **Unofficial:** mautrix-instagram or Beeper. | Meta checkpoints on bridged accounts are well documented. |
| Messenger | **Weak.** Copy and open the app; a deep link to a specific thread is unverified. | **Unofficial only:** mautrix-meta or Beeper. No official API for personal accounts. | Same Meta checkpoint risk. |
| Discord | **Weak.** Copy and open the app or a channel link. | **Official for bots only:** a bot can post where it is a member, as the bot, not as Liam. **As Liam:** a user-account bridge, which Discord's terms prohibit. | A bot fits servers Liam runs, not DMs. |
| LinkedIn | **Weak.** Copy and open the app. | **Unofficial only**, and LinkedIn kills such sessions quickly. | Not worth the risk to a professional identity. |
| Notification-only captures (any app) | **No in-place reply.** iOS gives apps no way to answer another app's notification. ANCS offers only accept/decline actions, not text replies. | Only through that network's own route above. | A notification capture can be answered only by the network's route. |

So, without taking any account risk, the hub can offer:

- **iMessage and SMS** with a real one-tap send and a known result;
- **WhatsApp** one-to-one with a prefilled chat;
- **copy-and-open** for everything else.

True background sending for WhatsApp, Instagram, Messenger, Discord and LinkedIn needs a bridge or
Beeper. That puts the account at risk.

## Connectors (the hub route), all optional and off by default

Each connector is a small module in the hub with one method, `send(draft)`, and it is enabled per
network in configuration. Candidates, in order of risk:

1. **Official APIs:** a Discord bot for Liam's own servers, and the Instagram messaging API if he
   converts to a professional account.
2. **Beeper Desktop's local API**, which can send. It runs only while the desktop app runs, on that
   machine. Whether it runs on a headless Linux VM is unverified.
3. **Self-hosted mautrix bridges** with a Matrix homeserver, which also give full two-way history
   instead of notification previews.

Hosting matters for routes 2 and 3. Meta and LinkedIn challenge logins from new places, so moving the
hub from home to a cloud host (for example Fly) makes bridges more likely to be flagged. A bridge
could stay at home while the hub moves.

## Hub changes

**Outbox table:** id, network, chat_id, resolved recipient, text, text_sha256, route, status
(pending, approved, handed_off, sent, rejected, expired, failed), created_by, approved_by (device),
timestamps and error.

**Tokens and scopes:**

| Token | Can | Cannot |
|---|---|---|
| MCP token (unchanged) | read tools | draft, approve, send |
| **Drafts token** (new, separate `/mcp/drafts` endpoint) | `draft_reply`, `list_drafts`, `cancel_draft` | read the inbox through this endpoint, approve, send |
| Device token (per device) | post ingest; **new:** see drafts, approve or reject them, report delivery results | read the inbox |

Giving device tokens outbox access widens them: today they can only post. A stolen phone token could
then approve drafts, but not create them, and only drafts Claude made. Face ID in the app is the
other half of the approval.

**Limits enforced in the hub:**

- drafts only to conversations already in the store, or to an explicit allowlist;
- per-network and overall rate limits;
- a maximum text length;
- expiry and single use;
- the text hash must match at approval.

**New device endpoints (additive to the v1 contract):**

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/v1/outbox?status=pending` | Drafts awaiting approval |
| `POST` | `/v1/outbox/{id}/approve` | Body `{"text_sha256": "..."}`; phone-route drafts move to approved, hub-route drafts are sent |
| `POST` | `/v1/outbox/{id}/reject` | Discard |
| `POST` | `/v1/outbox/{id}/result` | Body `{"status": "sent" \| "cancelled" \| "failed" \| "handed_off"}` from the phone route |

**New MCP tools on the drafts endpoint:**

- `draft_reply(network, chat_id, text)` returns the draft id, the resolved recipient, the route and
  the status. `chat_id` must exist in the store.
- `list_drafts(status?)` and `cancel_draft(id)`.

There is no approve or send tool.

## What the iOS app needs

- An outbox screen and a notification for each new draft, showing the recipient, network, route and
  exact text, with Approve (Face ID) and Reject.
- For the phone route:
  - the Messages compose sheet for iMessage and SMS;
  - the `wa.me` link for WhatsApp;
  - copy-and-open for the rest.
  It then reports the result.
- Push notifications need the hub to call Apple's push service with a key from Liam's Apple
  developer account. Without push, the app sees drafts only when opened or on iOS's occasional
  background refresh.

## Open decisions

1. Build the phone route first (no account risk), and leave hub-route connectors for later?
2. A separate drafts connector and token, as proposed, or drafting on the existing MCP endpoint?
3. Let device tokens approve drafts (with Face ID in the app), or add a separate approval token?
4. Apple push notifications for new drafts, or poll when the app opens?
5. Which networks, if any, are worth a bridge or Beeper connector, given the ban risk?
6. Approve only on the phone, or also through a tailnet-only web page on the hub?
