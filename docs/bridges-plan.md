# Self-hosted bridges plan (partly built)

Status on 26 December 2026: the hub's side of reading is built, as described in
[matrix-source.md](matrix-source.md). The bridge send route is not built. No homeserver or bridge setup
is recorded in this repository. The plan and Liam's decisions (see the end) date from 12 December 2026.

This is the hub route of [sending-design.md](sending-design.md). Liam has chosen to explore bridges, accepting
the risk of a ban. He wants his own Matrix homeserver and mautrix bridges, with no Beeper account.
**Signal stays out:** no Signal bridge, and the hub drops any room bridged from Signal.

## The idea

A Matrix homeserver plus one mautrix bridge per network. Each bridge logs in to a network as Liam
(like a linked device) and mirrors every chat into a Matrix room. The hub logs in to Matrix as Liam:

- it **reads** bridged chats in real time, with full text and not just notification previews. The built
  source skips encrypted messages and copies limited history: 3 days by default when it first sees a room,
  and at most 10 pages of 50 events per room when it fills a gap;
- it **sends** an approved draft by posting into that chat's room, and the bridge delivers it.

```
WhatsApp, Instagram, Messenger,      mautrix bridges ──▶ Matrix homeserver ◀── hub (as Liam's
LinkedIn, Discord                    (one per network)   (tailnet only, no      Matrix account)
  ▲                                                       federation)              │
  └──────── network traffic leaves from the home IP ────────────────────────────── │
                                                                    Claude ◀── MCP ┘
```

## Homeserver: Synapse (recommended) or continuwuity

| | Synapse | continuwuity |
|---|---|---|
| What | The reference homeserver (Python, Element), AGPL-3.0 | Community Rust fork of conduwuit, Apache-2.0 |
| Bridge support | mautrix bridges are developed and documented against it; appservice double puppeting is well trodden | Bridges work, but in March 2026 it added only *partial* support for appservice device masquerading "to decrease issues encountered with mautrix bridges". No 2026 report confirms each bridge runs cleanly. |
| Resources | Wants PostgreSQL; roughly 0.5–1 GB RAM for one user and a few bridges (estimate) | Single binary with an embedded database; a few hundred MB (estimate) |
| Admin | More moving parts | Simpler; appservices are registered through its admin bot |

**Recommendation: Synapse with PostgreSQL.** The bridges are the fragile part, so run them on the
homeserver they are built against. The resource difference is small on a Proxmox box. continuwuity is
a reasonable later swap once bridge support is confirmed.

Federation stays **off**. The homeserver only needs to talk to the bridges and the hub, so it lives
on the tailnet like the hub, and nothing is exposed to the internet. The bridges make outbound
connections to the networks themselves.

## Bridges

All are mautrix bridges (AGPL-3.0, by Tulir Asokan and contributors). Most are on the newer "bridgev2"
framework and release monthly. Check versions at setup time.

| Network | Bridge | Login (summary; verify in each bridge's docs) | Notes |
|---|---|---|---|
| WhatsApp | mautrix-whatsapp | Link as a device: scan a QR code or enter a pairing code in WhatsApp on the iPhone | WhatsApp added a passkey step to device linking in mid-2026, and the bridge added support in v26.07. How that step works for a self-hosted login is unverified. |
| Instagram | mautrix-instagram | Instagram web session (cookies) | Split out of mautrix-meta in July 2026 as a separate binary and image; mautrix-meta no longer does Instagram. |
| Messenger | mautrix-meta | Facebook or Messenger web session (cookies) | Registers as an end-to-end encrypted device, so it can read encrypted Messenger chats. |
| LinkedIn | mautrix-linkedin | Password login (added v26.11) or cookies | Rewritten in Go in late 2025. A September 2026 study saw LinkedIn kill sessions after about 20 seconds because of a stale browser version; whether current releases fix this is unconfirmed. |
| Discord | mautrix-discord | QR code from the Discord mobile app, or a token | Still on the older architecture (v0.7.x). |
| Google Messages | mautrix-gmessages | Pairs with the Google Messages app on an **Android** phone | **Does not apply** to an iPhone. Only useful if Liam keeps an Android phone for SMS/RCS. iMessage and SMS stay on the phone route. |

**Double puppeting** (appservice method) should be enabled. Then messages Liam sends from his phone
show up in Matrix as his own, and messages the hub sends are attributed to him rather than to a bridge
bot.

## How the hub reads and sends

**Recommended: the hub is a Matrix client logged in as Liam.**

- It gets an access token for Liam's Matrix account, using its own device name, for example
  `messagingmcp-hub`. The token is stored in a mode 600 file on the hub, and Claude never sees it.
- It runs a `/sync` loop and keeps the sync token in the store's state table, so restarts resume where
  they left off.
- It finds bridged rooms through the bridge info state event (`m.bridge`) that mautrix bridges put in
  each room. That event names the network, and the hub uses it to fill in `network`. Rooms bridged
  from Signal, or with no bridge info, are ignored.
- Each message becomes a store row:
  - source `matrix`;
  - the room as the conversation;
  - the sender's display name;
  - `is_from_me` when the sender is Liam.
- After an approved, signature-verified draft, the hub posts `m.room.message` to the room with the
  draft id as the transaction id, so a retry cannot send twice. It then watches for the bridge's
  delivery status event (mautrix bridges report send success or failure; the exact event is to be
  confirmed) and marks the draft sent or failed.

**Alternative: the hub as an appservice** whose namespace includes Liam's user. The homeserver would
push events to the hub (no sync loop or login device), and the hub could post as Liam. This has the
same power as the client token, but more setup and less portability. Keep it as a later option.

Either way, **the hub holds a credential that can post as Liam in every bridged chat.** The safeguards
are:

- the outbox sends a draft only with a valid approval signature from the phone's Secure Enclave key, unless
  Liam has set that network to "no phone approval" in [sending-design.md](sending-design.md);
- the token never leaves the hub VM;
- the read-only MCP token cannot reach the outbox. Only the separate drafts token can add to it;
- rate limits apply to every send.

Remember that the bridges themselves hold full sessions for every network.

## How bridges fit the approval flow

Nothing changes for Liam:

1. Claude drafts.
2. The phone shows the draft.
3. Liam approves with Face ID.
4. The hub verifies the signature.

What changes is the route. For a network with a working bridge, the draft's route is `bridge` and the
hub sends it. Otherwise it stays on the phone route.

Approving each message by hand also keeps sending at a human pace, which helps with spam detection.

**Duplicates with phone captures:** once a network is bridged, its phone notifications arrive as well
as the bridged messages. Liam has decided to **keep every notification**, because all phone
notifications are captured anyway ([notification-capture.md](notification-capture.md)). The hub links
each notification to the bridged message it duplicates, matching on network, conversation or sender,
text and a time window of a few minutes. Read tools then hide such notifications by default.

## Where it runs

**At home, on a separate Proxmox VM**, for example `bridges`:

- **Home IP:** Meta and LinkedIn challenge logins from new places, and a bridge maintainer has said
  that logging in from an unusual IP "will almost always cause the captcha". Cloud IP ranges such as
  Fly's are worse. Keep the bridges on the home connection even if the hub moves.
- **Separate from the hub:** the bridges VM holds every network session and the decrypted chats; the
  hub VM holds the store and the tokens. Splitting them limits what one compromise exposes and lets
  either be rebuilt alone.
- Tailnet only, federation off. The hub reaches the homeserver over Tailscale.

**Resources (estimates):** 2 vCPU, 4 GB RAM, 40 GB disk (media grows over time). Each bridge is
roughly 50–150 MB of RAM; Synapse and PostgreSQL are most of the rest. Include it in Proxmox backups.
Backups hold session secrets, so treat them as sensitive.

## Setup steps (outline)

1. **VM:** create a Debian VM `bridges`, install Tailscale, and install Docker with the compose
   plugin.
2. **Homeserver:** run PostgreSQL and Synapse with docker compose.
   - Set `server_name` to `liamt.dev` (see the decisions below).
   - Turn federation off and open registration only long enough to create Liam's account.
   - Publish it to the tailnet with `tailscale serve`.
3. **Matrix client:** Element on Liam's phone or laptop, for bridge logins and checks.
4. **Each bridge:**
   - generate its config and registration file;
   - point it at PostgreSQL;
   - register it with Synapse;
   - enable appservice double puppeting;
   - start it;
   - message its bot from Element to log in.
5. **One at a time:** start with one network, use it for a week, then add the next.
6. **Hub:** log the existing Matrix source in to Synapse and check it, as in
   [matrix-source.md](matrix-source.md). It has not run against a real homeserver yet. The bridge send route
   comes later.
7. **Updates:** pull new bridge images monthly. Networks change often, and stale bridges are more
   likely to be flagged.

The community `matrix-docker-ansible-deploy` playbook can install Synapse and all of these bridges.
It is an alternative to hand-written compose files if Liam prefers Ansible.

## Ban risk by network

From the research report. "Ban" means the network restricts or disables **Liam's account on that
network**, for example his WhatsApp number or Instagram profile. Nothing happens to the hub or the
Matrix server.

| Network | What happens to bridged accounts | Risk |
|---|---|---|
| Instagram, Messenger | The best-documented trouble. A long-running mautrix-meta issue has about 15 reports of "suspected automated behaviour" warnings, checkpoints, logouts and some disabled accounts, including on home IPs with 2FA. | **Highest.** Flags are common; permanent bans are rare but happen. |
| LinkedIn | Sessions killed quickly, captchas; terms prohibit automation and "copying cookies". No documented ban of a personal bridge user. | **High** for session churn; the downside is a professional identity. |
| WhatsApp | Terms prohibit unofficial clients, and WhatsApp bans for spam-like patterns. The linked-device route is widely used; new numbers and bulk sending are the known triggers. | **Medium.** Lower with an established number and human-paced sends. |
| Discord | Terms prohibit self-bots; the bridge's own docs warn that Discord "may ban users who are too suspicious". No citable 2023–2026 ban of a bridge user. | **Medium-low** on evidence, but explicitly against the rules. |

**Mitigations:**

- keep a home IP and steady hosting;
- limit history backfill;
- keep sending human-paced, which approval already enforces;
- keep 2FA on;
- update bridges promptly;
- add networks one at a time, the least valuable first.

## Hub changes this implies

Built:

- A `matrix` source module: sync loop, bridge-info mapping, Signal exclusion.
- Configuration for the homeserver URL, user id, token file and bridged networks.
- MCP: unchanged read tools. `list_sources` shows `source: matrix` for bridged networks.

Not built:

- A `bridge` route in the outbox, and the outbox table itself.
- Linking phone notifications to the bridged messages they duplicate (decision 6 below).

## Decisions (12 December 2026)

Relayed from a call with Liam:

1. **Synapse with PostgreSQL.**
2. **`server_name`: `liamt.dev`**, his own domain, "for now", with the server itself on a `matrix.`
   subdomain.
   - **Caution: `server_name` cannot be changed later.** It is part of every Matrix ID
     (`@liam:liamt.dev`) and of the bridges' ghost users. Changing it means a new homeserver, new IDs
     and logging in to every bridge again. Pick it as if it were final.
   - With federation off, the matrix subdomain only has to resolve for Liam's clients and the hub. One
     option is to keep it on the tailnet: point clients and the hub at the bridges VM's
     `tailscale serve` address. The other is a public DNS name with a certificate from a DNS-01
     challenge.
   - A `.well-known/matrix/client` file on `liamt.dev` would let Element find the server
     automatically, but it publishes that address. Entering the homeserver URL by hand avoids that.
3. **A separate `bridges` VM at home.**
4. **Order: Discord first, LinkedIn last.** The ones in between are to be decided as each settles.
5. **Backfill only a few days** of history on first login.
6. **Keep phone notifications** for bridged networks; the hub marks them as duplicates of the bridged
   messages (see above).
7. **Skip Google Messages**, since it needs an Android phone.
8. **The hub connects to Synapse as a normal Matrix client.**
9. **Approvals happen on the phone only** (recorded in [sending-design.md](sending-design.md)).
