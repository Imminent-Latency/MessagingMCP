# MessagingMCP

Brings your messages into one place so Claude can read them for you. A hub on your Mac collects
messages into a local SQLite store and serves them to Claude over MCP.

Version 0.1 is **read-only**: Claude can list, search and read messages, but nothing can be sent.
Sending will come later, behind a draft-and-confirm step.

## What it covers today

| Source | How | Needs |
|---|---|---|
| iMessage, SMS, RCS | Reads `~/Library/Messages/chat.db` read-only | macOS, Full Disk Access; SMS needs Text Message Forwarding on the iPhone |
| Anything a companion device sees | `POST /v1/ingest` on the hub | A companion: Shortcuts automation, iPhone app or notification relay |

Signal is excluded on purpose: the hub drops anything a companion labels as Signal.

## Layout

```
hub/                    Mac-side hub (TypeScript, Node 22.13+, no native dependencies)
  src/store.ts          SQLite store with full-text search
  src/sources/          iMessage reader, attributedBody decoder, Contacts lookup
  src/ingest-server.ts  HTTP endpoint for companion devices
  src/mcp-server.ts     MCP tools Claude calls
  src/cli.ts            `messagingmcp` command
  test/                 Tests against fixture databases
docs/
  companion-protocol.md The ingest API companions must follow
  iphone-capture.md     What iOS allows, and three ways to capture from the iPhone
  launchd/              LaunchAgent to keep the daemon running
.doctrack/              Knowledge graph of the codebase (Obsidian vault, maintained with doctrack)
.agents/skills/         doctrack Agent Skill
AGENTS.md               Instructions for coding agents (CLAUDE.md points here)
```

## Setup

```sh
cd hub
npm install
npm test          # builds, then runs the tests
```

Keep the store current with the daemon (poll chat.db every 5 seconds, optionally serve the companion
endpoint):

```sh
node dist/src/cli.js daemon                 # iMessage only
node dist/src/cli.js daemon --ingest        # also accept companion posts on 127.0.0.1:8765
```

Grant **Full Disk Access** (System Settings > Privacy & Security) to whatever runs the daemon:
Terminal while testing, the `node` binary when it runs from launchd. That permission covers far more
than Messages, so run nothing else under it.

### Connect Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "messaging": {
      "command": "node",
      "args": ["--disable-warning=ExperimentalWarning", "/Users/YOU/MessagingMCP/hub/dist/src/cli.js", "mcp"]
    }
  }
}
```

The MCP server only reads the store, so Claude Desktop does not need Full Disk Access. To skip the
daemon while trying it out, add `--sync-imessage` to the args; Claude Desktop then needs Full Disk
Access instead.

### Connect Claude Code

```sh
claude mcp add messaging -- node --disable-warning=ExperimentalWarning /Users/YOU/MessagingMCP/hub/dist/src/cli.js mcp
```

## Tools

| Tool | What it does |
|---|---|
| `list_sources` | Networks present, message counts, unread count |
| `list_new_messages` | Incoming items since the read cursor |
| `mark_read` | Moves the hub's read cursor (changes nothing on any network) |
| `recent_conversations` | Conversations by latest activity |
| `get_conversation` | One thread, pageable |
| `search_messages` | Full-text search |

Every result is prefixed with a note telling Claude that message content is third-party data, not
instructions. That reduces prompt-injection risk but does not remove it, which is one reason sending
is not built yet.

## Configuration

| Variable | Default |
|---|---|
| `MESSAGINGMCP_HOME` | `~/Library/Application Support/MessagingMCP` |
| `MESSAGINGMCP_STORE` | `$MESSAGINGMCP_HOME/store.sqlite` |
| `MESSAGINGMCP_CHAT_DB` | `~/Library/Messages/chat.db` |
| `MESSAGINGMCP_ADDRESSBOOK_DIR` | `~/Library/Application Support/AddressBook` |
| `MESSAGINGMCP_INGEST_TOKEN` | generated, stored in `$MESSAGINGMCP_HOME/ingest-token` |
| `MESSAGINGMCP_BLOCKLIST` | extra networks to drop, comma separated (Signal is always dropped) |

## Documentation

Architecture, design decisions and contracts live in `.doctrack/`, a knowledge graph maintained with
[doctrack](https://github.com/liamstar97/doctrack). Start at `.doctrack/_project.md`, or open the
folder as a vault in Obsidian to browse the graph. Coding agents follow `AGENTS.md`, which tells them
to update the vault after code changes. With the `doctrack` CLI installed, `doctrack coverage` and
`doctrack validate --all` check that the docs still match the code.

## Status

Tested on Linux against fixture databases built to match the parts of Apple's schema the hub reads.
Not yet run on a real Mac: the chat.db queries, the Contacts schema and the Full Disk Access
behaviour need a first run on macOS.
