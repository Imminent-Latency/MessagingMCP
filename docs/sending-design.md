# Sending through the hub (design, not built)

Status: proposal, 12 December 2026, with Liam's first answers recorded under "Decisions". Nothing here
is implemented yet, and the iOS details have not been checked on a device. The hub route is planned in
[bridges-plan.md](bridges-plan.md).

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
Claude ──draft_reply──▶ hub outbox ──push / poll──▶ iPhone app: Liam reviews and approves (tap, or Face ID per network)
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
3. Liam approves or rejects it. Approving signs the draft with an **approval key** that the app keeps
   in the phone's Secure Enclave. Whether that also needs Face ID is a per-network setting (see
   "Face ID per network" below). The signature covers the draft id, network, conversation, a hash of
   the text and the expiry. A draft that changes after it is shown therefore cannot be approved, and a
   stolen device token alone cannot approve anything.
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
2. **Self-hosted mautrix bridges** on Liam's own Matrix homeserver, which also give full two-way
   history instead of notification previews. **Chosen for exploration first**; planned in
   [bridges-plan.md](bridges-plan.md).
3. ~~Beeper Desktop's local API~~: dropped. Liam does not want Beeper's managed service.

Hosting matters for bridges. Meta and LinkedIn challenge logins from new places, so bridges stay at
home even if the hub later moves to a cloud host.

## Hub changes

**Outbox table:** id, network, chat_id, resolved recipient, text, text_sha256, route, status
(pending, approved, handed_off, sent, rejected, expired, failed), created_by, approved_by (device),
timestamps and error.

**Tokens and scopes:**

| Token | Can | Cannot |
|---|---|---|
| MCP token (unchanged) | read tools | draft, approve, send |
| **Drafts token** (new, separate `/mcp/drafts` endpoint) | `draft_reply`, `list_drafts`, `cancel_draft` | read the inbox through this endpoint, approve, send |
| Device token (per device) | post ingest; **new:** list drafts and report phone-route results | read the inbox, approve |
| Approval keys (per phone, Secure Enclave: a tap key and a Face ID key) | sign an approval or rejection for one draft; the Face ID key also signs setting changes | anything else; the private keys never leave the phone |

Device tokens gain read access to the outbox only: drafts are text Claude wrote, not inbox content. The
hub stores each phone's two approval public keys, registered once by pairing (for example
`messagingmcp approver add liam-iphone`, which prints a one-time code the app submits with its public
keys). It verifies every approval signature (ECDSA P-256) before anything is sent.

**Face ID per network.** Liam can turn the Face ID step on or off for each network from the phone
app. It is **on by default**.

- **Two keys.** iOS fixes a Secure Enclave key's access rules when the key is created, so the app
  makes two at pairing:
  - a **Face ID key**, usable only after Face ID (the current enrolment);
  - a **tap key**, usable whenever the phone is unlocked, on this device only.
- **The hub enforces the setting.** For a network with Face ID on, the hub accepts approvals only
  when they are signed by the Face ID key. With it off, it also accepts the tap key. Either way, every
  send is signed on Liam's phone after he has seen the draft.
- **Changing the setting needs Face ID.** The app signs the change with the Face ID key, and the hub
  rejects any change without that signature. The endpoint takes device credentials only, so the MCP
  and drafts tokens cannot reach it.
- **Re-enrolment.** If Liam changes his enrolled faces, the Face ID key stops working by design. The
  app then re-pairs, which needs `messagingmcp approver add` on the VM again.

**What turning Face ID off gives up:**

- Anyone holding the unlocked phone can approve drafts for that network.
- Fatigue is more likely: a tap is easy to give without reading. The app should still show the full
  text and recipient before the button, and should not offer Approve as a notification action, so
  approval always happens on the review screen.
- Settings that are on keep their protection even if the tap key is misused, because the hub would
  refuse a tap-key signature for them.
- A sensible pattern is Face ID off for low-stakes networks (Discord) and on for ones where a wrong
  message costs more (LinkedIn, WhatsApp).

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
| `POST` | `/v1/outbox/{id}/approve` | Body: the signed approval (draft id, network, chat, text_sha256, expiry, signature); phone-route drafts move to approved, hub-route drafts are sent |
| `POST` | `/v1/outbox/{id}/reject` | Discard (also signed) |
| `POST` | `/v1/outbox/{id}/result` | Body `{"status": "sent" \| "cancelled" \| "failed" \| "handed_off"}` from the phone route |

**New MCP tools on the drafts endpoint:**

- `draft_reply(network, chat_id, text)` returns the draft id, the resolved recipient, the route and
  the status. `chat_id` must exist in the store.
- `list_drafts(status?)` and `cancel_draft(id)`.

There is no approve or send tool.

## What the iOS app needs

- An outbox screen and a notification for each new draft, showing the recipient, network, route and
  exact text, with Approve (a tap, or Face ID where that network's setting is on) and Reject. Approve
  is offered only on this screen, never as a notification action.
- A settings screen with a Face ID switch for each network (default on). Changing a switch needs
  Face ID.
- For the phone route:
  - the Messages compose sheet for iMessage and SMS;
  - the `wa.me` link for WhatsApp;
  - copy-and-open for the rest.
  It then reports the result.
- Two Secure Enclave keys created at pairing: a Face ID key and a tap key.
- Push notifications: the hub calls Apple's push service (APNs) with a key from Liam's Apple
  Developer Program account. The push carries only a draft id; the app fetches the text over the
  tailnet.

## Decisions (12 December 2026)

1. **Phone route is the baseline**, for every network that has one.
2. **Separate drafts connector and token.**
3. **Approval uses its own keys** in the phone's Secure Enclave, not the device ingest token. Face ID
   is a per-network switch, default on, that only Face ID can change; the hub enforces it.
4. **APNs push** for new drafts; Liam has the Apple Developer Program.
5. **Explore bridges first** for the hub route; Liam accepts the ban risk. Self-hosted mautrix bridges
   on his own Matrix homeserver, no Beeper account: see [bridges-plan.md](bridges-plan.md).
6. Not yet confirmed: **approval on the phone only** for now; a tailnet web page could come later.
