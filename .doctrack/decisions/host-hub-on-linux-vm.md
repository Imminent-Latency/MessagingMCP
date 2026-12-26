---
type: decision
status: accepted
date: "2026-12-12"
related_features:
  - "[[features/hub-runtime]]"
  - "[[features/companion-ingest]]"
  - "[[features/message-store]]"
last_updated: "2026-12-26"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
aliases:
  - "Decision: Host the Hub on a Linux VM"
summary: "Run the hub as a systemd service on a Linux VM reachable only over Tailscale."
---
# Decision: Host the Hub on a Linux VM

## Status
**Accepted**

## Context
The first version ran on the user's Mac and read iMessage from the Messages database. On 12 December 2026 the user decided the hub will run on a virtual machine on their Proxmox server, fed by the IosMessagingHub iPhone app, with a Mac source added later if needed.

## Decision
Run the hub as a systemd service on a Linux VM reachable only over Tailscale. Remove the iMessage reader, Contacts lookup and launchd template from the main line; they are preserved on the `claude/mac-hub` branch. All messages arrive through the ingest endpoint.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| Keep the Mac hub | iMessage history with no phone app | Needs an always-on Mac with Full Disk Access | User chose the VM |
| Run both now | Covers everything | Two deployments before either is proven | Mac source can return later as one more writer |

## Consequences
No Full Disk Access, no macOS dependency, always-on hosting the user already runs. At the time of this decision the phone was the only source, so coverage depended on what iOS lets the app see ([[references/iphone-capture|iPhone Capture]]). Since 15 December 2026 the [[features/matrix-source|Matrix Source]] is a second source that does not need the phone. Supersedes [[decisions/split-daemon-and-mcp-processes|Split Daemon and MCP Processes]].
