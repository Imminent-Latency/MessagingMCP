# Running the hub on a Proxmox VM

The hub runs on a small Debian VM and is reachable only over Tailscale, over HTTPS. An iPhone posts
messages and notifications to it, and it can copy bridged Matrix rooms. Claude and other agents read
them through MCP. Nothing in it needs a Mac.

These steps were run end to end on a Debian 13 VM (Node 22.24, Tailscale 1.106) on 2026-12-14. That was
before the Matrix source existed, so the optional Matrix step was not part of the run.

## 1. Create the VM

Use a current Debian release. The hub is light: 1 vCPU, 512 MB RAM and a few GB of disk are
plenty. Enable the Proxmox backup job for it, since the store holds your message history.

## 2. Install Node and Tailscale

```sh
# Node 22.13 or later (the hub uses Node's built-in SQLite)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git

curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
```

In the Tailscale admin console:

- Name the machine `hub`, so its address is `hub.<tailnet>.ts.net`.
- Under DNS, make sure MagicDNS is on and enable **HTTPS Certificates**. `tailscale serve` needs both.

Certificates are public: the name `hub.<tailnet>.ts.net` will appear in Certificate Transparency
logs. The name is visible, but the machine is still reachable only from your tailnet.

## 3. Install the hub

Clone the `main` branch, which is the repository's default. The old Mac hub is parked on
`claude/mac-hub`, which has no `deploy/` folder.

```sh
sudo useradd --system --home /var/lib/messagingmcp --shell /usr/sbin/nologin messagingmcp
sudo git clone -b main https://github.com/Imminent-Latency/MessagingMCP.git /opt/messagingmcp
cd /opt/messagingmcp/hub
sudo npm ci
sudo npm run build
```

## 4. Start the service

```sh
sudo cp /opt/messagingmcp/deploy/systemd/messagingmcp.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now messagingmcp
journalctl -u messagingmcp -f
```

The hub listens on 127.0.0.1:8765 only: nothing on your LAN can reach it.

## 5. Publish it to the tailnet over HTTPS

```sh
sudo tailscale serve --bg 8765
tailscale serve status
```

This makes `https://hub.<tailnet>.ts.net` forward to the hub, with a certificate Tailscale obtains and
renews. The setting survives reboots. The first request after enabling it can take up to a minute
while the certificate is issued (about 30 seconds on the first test VM). Do not use `tailscale funnel`, which would publish it to the internet.

## 6. Create tokens

Define a helper for this shell session:

```sh
hub() { sudo -u messagingmcp MESSAGINGMCP_HOME=/var/lib/messagingmcp \
  node --disable-warning=ExperimentalWarning /opt/messagingmcp/hub/dist/src/cli.js "$@"; }
```

Each device that posts gets its own ingest token:

```sh
hub token ingest liam-iphone     # goes into the iPhone app on that phone
hub token list                   # devices that can post
hub token rotate liam-iphone     # new token; the old one stops working
hub token revoke liam-iphone     # that device can no longer post
```

Claude gets the MCP token:

```sh
hub token mcp
```

Ingest tokens can only post and the MCP token can only read, so a lost phone cannot be used to read
your messages through the hub; revoke its token and the rest keep working. The hub stores each message
with the name of the device whose token posted it. Token changes apply on the next request, without a
restart. To rotate the MCP token, delete /var/lib/messagingmcp/mcp-token, restart the service, and
run `hub token mcp` again.

## 7. Connect Claude or another agent

The agent must run on a machine in your tailnet. Any MCP client works if it supports Streamable HTTP
and can send a header:

| Setting | Value |
|---|---|
| URL | `https://hub.<tailnet>.ts.net/mcp` |
| Header | `Authorization: Bearer <mcp token>` |
| Transport | Streamable HTTP, stateless, JSON responses. The hub answers GET and DELETE on `/mcp` with 405. |

A client that only launches local commands can use a stdio bridge, as Claude Desktop does below. On the
VM itself, `hub mcp` serves the same tools on stdio.

HTTP clients all use the same MCP token. A stdio client uses no token: it needs access to the store file
instead. Every client that reads the same store, over HTTP or stdio, shares one read cursor, so
`mark_read` from one moves it for all of them.

**Claude Code**:

```sh
claude mcp add --transport http messaging https://hub.<tailnet>.ts.net/mcp \
  --header "Authorization: Bearer <mcp token>"
```

**Claude Desktop** launches only local commands, so bridge to the HTTP endpoint with the
third-party `mcp-remote` package (MIT, npm). Put the token in a file on the Mac, readable only by you,
so it does not appear in the process list:

```sh
printf 'Authorization: Bearer <mcp token>\n' > ~/.messagingmcp-header && chmod 600 ~/.messagingmcp-header
```

```json
{
  "mcpServers": {
    "messaging": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://hub.<tailnet>.ts.net/mcp",
               "--header-file", "/Users/YOU/.messagingmcp-header", "--no-oauth"]
    }
  }
}
```

**claude.ai and the Claude mobile apps** are not supported for now. They reach custom connectors from
Anthropic's servers, which cannot reach a tailnet-only hub, and the plan is to confirm that messages
are collected properly before considering any public endpoint. The hub may later move off the home
network (for example to Fly) to limit the blast radius.

## Optional: read bridged Matrix rooms

Once a Matrix homeserver with mautrix bridges is running, log the hub in with
`hub matrix login --homeserver <url> --user <matrix user>` and restart the service. See
[matrix-source.md](matrix-source.md).

## 8. Check it

```sh
curl https://hub.<tailnet>.ts.net/v1/health      # {"ok":true}
```

Then post a test message as described in docs/companion-protocol.md and ask Claude to run
list_new_messages.

## Updating

```sh
cd /opt/messagingmcp && sudo git fetch origin && sudo git switch main && sudo git pull --ff-only \
  && cd hub && sudo npm ci && sudo npm run build \
  && sudo systemctl restart messagingmcp
```

The steps are chained, so the service restarts only after a successful build.

`git switch main` matters for the VM set up on 14 December 2026. It was checked out on the
`claude/vm-hub` branch, which does not have the Matrix source.
