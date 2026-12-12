# Running the hub on a Proxmox VM

The hub runs on a small Linux VM (or LXC container) and is reachable only over Tailscale. The iPhone
app posts messages and notifications to it; Claude reads them through MCP. Nothing in it needs a Mac.

None of these steps have been run on the real VM yet; they were checked on a generic Linux machine.

## 1. Create the VM

Any current Debian or Ubuntu works. The hub is light: 1 vCPU, 512 MB RAM and a few GB of disk are
plenty. Enable the Proxmox backup job for it, since the store holds your message history.

## 2. Install Node and Tailscale

```sh
# Node 22.13 or later (the hub uses Node's built-in SQLite)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs git

curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
tailscale ip -4        # note this address, e.g. 100.x.y.z
```

In the Tailscale admin console, give the VM a name such as `hub` so MagicDNS resolves `hub` to it.

## 3. Install the hub

```sh
sudo useradd --system --home /var/lib/messagingmcp --shell /usr/sbin/nologin messagingmcp
sudo git clone https://github.com/Imminent-Latency/MessagingMCP.git /opt/messagingmcp
cd /opt/messagingmcp/hub
sudo npm ci
sudo npm run build
```

## 4. Configure and start it

```sh
echo "HUB_HOST=$(tailscale ip -4)" | sudo tee /etc/messagingmcp.env
echo "HUB_PORT=8765" | sudo tee -a /etc/messagingmcp.env
sudo cp /opt/messagingmcp/deploy/systemd/messagingmcp.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now messagingmcp
journalctl -u messagingmcp -f
```

Binding to the Tailscale address keeps the hub off your LAN and the internet. The listener is plain
HTTP; Tailscale's WireGuard tunnel encrypts it in transit.

## 5. Get the two tokens

```sh
sudo -u messagingmcp MESSAGINGMCP_HOME=/var/lib/messagingmcp \
  node /opt/messagingmcp/hub/dist/src/cli.js token ingest   # goes into the iPhone app
sudo -u messagingmcp MESSAGINGMCP_HOME=/var/lib/messagingmcp \
  node /opt/messagingmcp/hub/dist/src/cli.js token mcp      # goes into Claude
```

The ingest token can only post; the MCP token can only read. A lost phone therefore cannot be used to
read your messages through the hub. To rotate a token, delete its file in /var/lib/messagingmcp and
restart the service.

## 6. Connect Claude

Claude must be on a machine in your tailnet.

**Claude Code** (HTTP):

```sh
claude mcp add --transport http messaging http://hub:8765/mcp \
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
      "args": ["-y", "mcp-remote", "http://hub:8765/mcp",
               "--header-file", "/Users/YOU/.messagingmcp-header", "--no-oauth", "--allow-http"]
    }
  }
}
```

`--allow-http` is needed because the hub speaks plain HTTP inside the tailnet; Tailscale encrypts it.

**claude.ai and the Claude mobile apps** connect to custom connectors from Anthropic's servers, which
cannot reach a Tailscale-only address. Using them would mean publishing the endpoint (for example
with Tailscale Funnel) and putting OAuth in front of it. That is not set up; see the open decisions in
the README.

## 7. Check it

```sh
curl http://hub:8765/v1/health      # {"ok":true}
```

Then post a test message as described in docs/companion-protocol.md and ask Claude to run
list_new_messages.

## Updating

```sh
cd /opt/messagingmcp && sudo git pull && cd hub && sudo npm ci && sudo npm run build
sudo systemctl restart messagingmcp
```
