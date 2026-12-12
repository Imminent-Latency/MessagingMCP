---
type: decision
status: accepted
date: "2026-12-12"
related_features:
  - hub-runtime
  - companion-ingest
  - message-store
last_updated: "2026-12-12"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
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
No Full Disk Access, no macOS dependency, always-on hosting the user already runs. The phone becomes the single source, so coverage depends on what iOS lets the app see ([[references/iphone-capture|iPhone Capture]]). Supersedes [[decisions/split-daemon-and-mcp-processes|Split Daemon and MCP Processes]].
