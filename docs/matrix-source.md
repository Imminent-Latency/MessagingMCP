# Matrix source (bridged rooms)

The hub can log in to a Matrix homeserver as you and copy messages from rooms that a mautrix bridge
manages, such as Discord through mautrix-discord, into its store. Claude then reads them with the
same tools as everything else, with `source: matrix` and the network the bridge names, for example
`discord`.

It only reads. The hub never sends, joins, leaves, reacts or edits anything in Matrix, so nothing
ever reaches a bridge or a network from the hub. Logging in and out are the only requests that change
your account, and they only touch the hub's own device. Sending through bridges is designed in
[sending-design.md](sending-design.md) and [bridges-plan.md](bridges-plan.md) and is not built.

As of 26 December 2026 this source is tested against a fake homeserver only. No run against a real
homeserver is recorded.

```
Discord ◀── mautrix-discord ──▶ Synapse ◀── /sync over HTTPS ── hub ──▶ store ──▶ Claude (MCP)
             (bridges VM)       (tailnet)    (hub's own device)
```

## Before you start

- **Synapse is up** and reachable from the hub VM over the tailnet, for example through
  `tailscale serve` on the bridges VM. The hub needs HTTPS unless the address is loopback or a
  Tailscale IP.
- **You have a Matrix account** on it, and the bridge is logged in to the network for that account.
- **You are in the bridged rooms.** With double puppeting on, the bridge joins you to each room
  itself. Without it, the bridge invites you, and you accept the invites in Element. The hub logs
  invites but never accepts them.
- **Bridge encryption is off** for bridged rooms (in mautrix-discord's config, `encryption.default`
  and `encryption.require` stay `false`, which is the default). The hub cannot read end-to-end
  encrypted rooms. It logs each one once and stores nothing from it. With the homeserver on the
  tailnet and federation off, encryption adds little here.

## Log the hub in

On the hub VM, with the `hub` shell function from [vm-setup.md](vm-setup.md):

```sh
hub matrix login --homeserver https://<homeserver address> --user @you:<server name>
sudo systemctl restart messagingmcp
```

`matrix login` asks for your Matrix password without showing it, or reads the first line of stdin
when piped. It logs in as a new device named `messagingmcp-hub` and keeps only the access token, in
`matrix-session.json` in the hub's data folder (mode 600). The password is not stored. The token can
read every room you are in, so it never leaves the VM and Claude never sees it.

On restart, `serve` finds the session and starts syncing. The journal shows
`matrix: syncing @you:<server name> from https://...` and then a count each time new messages arrive.

```sh
hub matrix status    # homeserver, user, device, and what has been copied per network
hub matrix logout    # ends the hub's device session on the homeserver and deletes the token
```

Run `serve` with `--no-matrix` to keep the listener running without syncing. If the homeserver ever
rejects the token (for example after you sign the device out in Element), the hub logs that and stops
syncing until you run `matrix login` again and restart.

## Settings

Set these in the unit, for example with `sudo systemctl edit messagingmcp`:

```ini
[Service]
Environment=MESSAGINGMCP_MATRIX_NETWORKS=discord
Environment=MESSAGINGMCP_MATRIX_BACKFILL_DAYS=3
```

| Variable | Default | What it does |
|---|---|---|
| `MESSAGINGMCP_MATRIX_NETWORKS` | every bridged network | Comma-separated networks to store, e.g. `discord`. Others are skipped. |
| `MESSAGINGMCP_MATRIX_BACKFILL_DAYS` | `3` | How much history to copy the first time the hub sees a room. `0` copies only new messages. |
| `MESSAGINGMCP_BLOCKLIST` | `signal`, `org.whispersystems` | Also applies here: a room whose bridge names a blocked network is never stored. |

## What gets stored

| Store field | From |
|---|---|
| `source` | `matrix` |
| `network` | The bridge's protocol id in the room's bridge info state event (`m.bridge`, or the older `uk.half-shot.bridge`). mautrix-discord's `discordgo` becomes `discord`; Meta's `facebook` becomes `messenger`; others are kept as the bridge names them. |
| external id | The Matrix event id, so a message is never stored twice. |
| `chat_id`, `chat_name` | The room id, and the room's name (or the bridged channel's name). |
| `sender`, `sender_name` | The Matrix user id (the bridge's ghost user for the other person), and their display name in the room. |
| `is_from_me` | The sender is the account the hub logged in as. With double puppeting, that includes what you send from Discord itself. |
| `body` | Text, notices and emotes as written; media as `[image] name`, `[file] name` and so on (the file itself is not downloaded); replies without the quoted copy of the earlier message. Cut at 20,000 characters, like ingest. |
| `sent_at` | The event's server timestamp. |

Skipped: rooms with no bridge info (your own Matrix rooms, the bridge bot's management room), the
bridge bot's own notices, edits and deletions (the original message stays as first stored), and
encrypted events.

## How syncing works

- The hub runs a long-polling `/sync` loop with a filter that asks only for messages, room names,
  members and bridge info. After each round it saves the sync token in the store's `state` table
  (`matrix.next_batch`), so a restart resumes where it stopped.
- What it learns about each room (bridged or not, network, name) is saved as `matrix.room:<room id>`,
  so a room is checked once. For a room it has not seen, it reads the room's state.
- **Backfill:** the first sync copies the last few days (the setting above). When the homeserver
  reports a gap, for example after the hub was down, the hub pages back through the room's history,
  up to 10 pages of 50 events per room, until it reaches the window or the last message it stored.
- Errors are retried with a growing wait, up to a minute. A rejected token stops the loop.

To copy history again from scratch, stop the hub and delete the `matrix.next_batch` row from the
`state` table. Messages already stored are kept and are not duplicated.

## Testing it end to end

1. Log the hub in and restart it, as above.
2. Send yourself a Discord message from another account, or post in a bridged channel.
3. Check `hub matrix status`, then ask Claude for your new Discord messages (`list_new_messages`
   with `network: "discord"`).
