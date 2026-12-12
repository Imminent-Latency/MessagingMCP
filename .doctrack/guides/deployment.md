---
type: guide
last_updated: "2026-12-12"
status: active
tags:
  - doctrack/type/guide
  - doctrack/status/active
  - doctrack/audience/human
---
# Deployment Guide (your Mac)

## 1. Build
Follow [[guides/development|Development Guide]] steps 1 and 2 on the Mac.

## 2. Grant Full Disk Access
System Settings, Privacy & Security, Full Disk Access: add the app that runs the daemon (Terminal while testing, the node binary when run from launchd). This permission covers far more than Messages; run nothing else under it.

## 3. Keep the daemon running
Copy the LaunchAgent template from the docs launchd folder into your LaunchAgents folder, replace the paths, then load it:

```bash
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.messagingmcp.hub.plist
```

Add the ingest flag and a Tailscale host to the daemon arguments only when a companion device needs to post.

## 4. Connect Claude
Register the mcp command with Claude Desktop (claude_desktop_config.json) or Claude Code (claude mcp add). The MCP server reads only the hub's store and needs no Full Disk Access.

## 5. Check it
Ask Claude to run list_sources. A zero iMessage count usually means Full Disk Access is missing; the daemon log says so.
