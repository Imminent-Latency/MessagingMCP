# Sending through the hub (design, not built)

Status: proposal, 12 December 2026, with Liam's first answers recorded under "Decisions". Nothing here
is implemented in the hub, and the iOS details have not been checked on a device. The hub route is
planned in [bridges-plan.md](bridges-plan.md).

The IosMessagingHub app skeleton has draft screens that follow an older, different contract. It calls
the MCP tools `list_pending_drafts` and `resolve_draft`, and it offers Send as a notification button.
This design uses `/v1/outbox` endpoints with signed approvals and rules out approving from a
notification. The app has to change when this is built.

The "no phone approval" level departs from the ground rule in AGENTS.md, which requires a
server-side confirm step before any send. That rule must be revised in the same change that builds
this level; until then it stands.

## Goal and rules

Liam wants the hub to be two-way where a network allows it, accepting that some captures (iMessage,
notification mirrors) will be limited. The rules from the read-only version still hold:

1. **Every message is confirmed by Liam.** Where that happens is set per network (see "Approval
   level per network"):
   - on the phone with Face ID (the default), enforced by the hub;
   - on the phone with a tap, enforced by the hub;
   - in his assistant app before it calls the hub ("no phone approval"). For those networks the hub
     no longer enforces confirmation, and the assistant app is responsible for it.
2. **Claude cannot approve or change approval levels.** No MCP token can approve, and no MCP tool
   does. Where phone approval is off, the drafts token itself is the authority to send, which is why
   it is kept separate.
3. **The read-only MCP token stays read-only.** Drafting gets its own connector and token, so a
   digest or triage session can run with no outward capability at all.
4. **Signal stays out.** No Signal route, in or out.

## How a message goes out

```
Claude ──send_message─▶ hub outbox ──push / poll──▶ iPhone app: Liam approves (Face ID or tap, per network;
                                                         skipped where the level is "none")
 (drafts token)         (pending)                        │
                                                         ├─▶ phone route: the app opens a prefilled
                                                         │   compose screen; Liam taps Send there
                                                         └─▶ hub route: the hub sends through a
                                                             connector (bridge or official API)
```

1. Claude calls `send_message` with a conversation from the store and the text. The hub checks the
   conversation exists and applies limits. If that network needs phone approval, the hub stores a
   **pending** draft, and Claude gets back the draft id, a preview, and word that it needs Liam's
   approval. If the network is set to no phone approval, the hub skips steps 2 and 3 and delivers it
   (step 4) straight away.
2. The iPhone app gets the draft, by push notification or when it next opens, and shows the real
   recipient (from the store, not from Claude's text), the network, the route and the exact text.
3. Liam approves or rejects it. Approving signs the draft with an **approval key** that the app keeps
   in the phone's Secure Enclave. Whether that also needs Face ID is a per-network setting (see
   "Approval level per network" below). The signature covers the draft id, network, conversation, a hash of
   the text and the expiry. A draft that changes after it is shown therefore cannot be approved, and a
   stolen device token alone cannot approve anything.
4. Delivery happens by one of two routes:
   - **Phone route:** the app opens the network's own compose screen with the text filled in, and
     Liam taps Send. The app reports the outcome (sent, cancelled or failed) where iOS tells it,
     and "handed off" where it doesn't.
   - **Hub route:** the hub sends through a connector and records the result.

   Bridged networks use the hub route: the server sends. Only iMessage and SMS go out from the phone,
   and the Messages compose sheet always needs Liam's tap, whatever the approval level, because iOS
   requires it.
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
| **Drafts token** (new, separate `/mcp/drafts` endpoint) | `send_message`, `list_drafts`, `cancel_draft`; **sends directly** on networks set to no phone approval | read the inbox through this endpoint, approve, change levels |
| Device token (per device) | post ingest; **new:** list drafts and report phone-route results | read the inbox, approve |
| Approval keys (per phone, Secure Enclave: a tap key and a Face ID key) | sign an approval or rejection for one draft; the Face ID key also signs setting changes | anything else; the private keys never leave the phone |

Device tokens gain read access to the outbox only: drafts are text Claude wrote, not inbox content. The
hub stores each phone's two approval public keys, registered once by pairing (for example
`messagingmcp approver add liam-iphone`, which prints a one-time code the app submits with its public
keys). It verifies every approval signature (ECDSA P-256) before anything is sent.

**Approval level per network.** Each network has one of three levels, set from the phone app:

| Level | What Liam does | Who enforces it |
|---|---|---|
| **Face ID** (default for every network) | Reviews the draft on the phone and approves with Face ID | The hub accepts only a signature from the Face ID key |
| **Tap** | Reviews the draft on the phone and taps Approve | The hub accepts a signature from the tap key or the Face ID key |
| **No phone approval** | Confirms in his assistant app before it calls the hub | The assistant app; the hub sends on the drafts token alone |

- **Two keys.** iOS fixes a Secure Enclave key's access rules when the key is created, so the app
  makes two at pairing:
  - a **Face ID key**, usable only after Face ID (the current enrolment);
  - a **tap key**, usable whenever the phone is unlocked, on this device only.
- **Changing a level needs Face ID.** The app signs the change with the Face ID key, and the hub
  rejects any change without that signature. The endpoint takes device credentials only, so the MCP
  and drafts tokens cannot change levels, even to lower them.
- **iMessage and SMS** still need Liam's tap in the Messages compose sheet at every level, because
  iOS requires it. "No phone approval" only skips the hub's approval screen before that sheet.
- **Re-enrolment.** If Liam changes his enrolled faces, the Face ID key stops working by design. The
  app then re-pairs, which needs `messagingmcp approver add` on the VM again.

**What each step down gives up:**

- **Tap instead of Face ID.**
  - Anyone holding the unlocked phone can approve for that network.
  - A tap is easy to give without reading. The app shows the full text and recipient before the
    button, and never offers Approve as a notification action.
- **No phone approval.**
  - **The drafts token becomes a send token** for that network: whoever holds it can send as Liam,
    with no check on the phone.
  - A prompt injection that gets Claude to call `send_message` is then stopped only by the assistant
    app's confirmation. That confirmation must show the exact recipient and text, and must never be
    set to "always allow".
  - The hub can no longer prove that Liam saw the message.
- Networks that stay on Face ID keep full protection whatever happens on the others.

**Safeguards that apply when any network is set to no phone approval:**

- **Separate token.** The drafts token stays separate from the read-only MCP token, on its own
  endpoint. A read-only session, such as a scheduled digest, therefore never holds it.
- **Rate limits.** Per-network limits, stricter at this level (for example a few sends per hour per
  network, and a daily cap). Sends go only to conversations already in the store.
- **Audit log** of every send at every level, kept in the hub's store. Each entry records:
  - time, network and conversation;
  - the exact text;
  - the level used;
  - which key or token authorised it;
  - the result.
  The phone app shows the log, so Liam can spot anything he didn't confirm.
- **Fast revocation.**
  - On the VM, `messagingmcp token revoke drafts` and `token rotate drafts` cut the token off on the
    next request.
  - In the phone app, a single "require Face ID everywhere" switch (signed with Face ID) puts every
    network back to Face ID at once.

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

- `send_message(network, chat_id, text)`: on networks that need phone approval it queues a draft
  and returns the draft id, resolved recipient, route and status; on networks set to no phone approval
  it sends and returns the result. Its description says plainly that it may send immediately, so the
  assistant's own confirmation prompt means what it says. `chat_id` must exist in the store.
- `list_drafts(status?)` and `cancel_draft(id)`.

There is no approve tool, and no tool can change approval levels.

## What the iOS app needs

- An outbox screen and a notification for each new draft, showing the recipient, network, route and
  exact text, with Approve (a tap, or Face ID where that network's setting is on) and Reject. Approve
  is offered only on this screen, never as a notification action.
- A settings screen with an approval level for each network (Face ID, tap, or none; default Face
  ID), a "require Face ID everywhere" switch, and the send audit log. Changing a level needs Face ID.
- For the phone route:
  - the Messages compose sheet for iMessage and SMS;
  - the `wa.me` link for WhatsApp;
  - copy-and-open for the rest.
  It then reports the result.
- Two Secure Enclave keys created at pairing: a Face ID key and a tap key.
- Push notifications: the hub calls Apple's push service (APNs) with a key from Liam's Apple
  Developer Program account. The push carries only a draft id; the app fetches the text over the
  tailnet.

## Open points to settle before building

A review on 26 December 2026 found these gaps. They are not decided.

- **The signature does not cover the action.** Approve and reject are signed with the same key, and the signed
  fields name only the draft. The signature should also say which of the two it is.
- **A stored conversation is not permission to send.** Any stranger who writes creates one. The recipient
  allowlist in `AGENTS.md` should be required as well, not offered as an alternative.
- **"No phone approval" is unclear on the phone route.** iMessage and SMS still have to reach the app, but the
  design only lets the app fetch drafts that await approval.

## Decisions (12 December 2026)

1. **Phone route is the baseline**, for every network that has one.
2. **Separate drafts connector and token.**
3. **Approval uses its own keys** in the phone's Secure Enclave, not the device ingest token. Face ID
   is the default.
   - **Approval level per network:** Face ID, tap, or no phone approval (when Liam's assistant app
     confirms each send itself). The default is Face ID, and only a Face ID signature can change a
     level.
   - With no phone approval, the drafts token sends directly. It therefore stays separate from the
     read-only token, with rate limits, an audit log and fast revocation.
   - Bridged networks send from the server. Only iMessage and SMS go out from the phone, and they
     always need a tap in iOS's compose sheet.
4. **APNs push** for new drafts; Liam has the Apple Developer Program.
5. **Explore bridges first** for the hub route; Liam accepts the ban risk. Self-hosted mautrix bridges
   on his own Matrix homeserver, no Beeper account: see [bridges-plan.md](bridges-plan.md).
6. **Approval on the phone only**, confirmed by Liam. There is no web approval page.
