---
type: decision
status: accepted
date: "2026-12-12"
related_features:
  - mcp-server
last_updated: "2026-12-12"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
---
# Decision: Ship Read-Only First

## Status
**Accepted**

## Context
A send tool combined with private data and untrusted inbound text is the classic exfiltration pattern; a published 2025 attack on a WhatsApp MCP server used exactly that. The research report behind this project recommended starting read-only, and the user asked that any sends be drafted for their confirmation.

## Decision
Expose only read tools plus the local `mark_read` cursor. Sending is deferred until it can be built as drafts the user confirms, enforced in the server, with a recipient allowlist, rate limits and a separate, normally disabled connector. See [[concepts/read-only-by-default|Read-Only by Default]].

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| Send tool now | Useful immediately | Opens the exfiltration path before guardrails exist | Risk outweighs value for a first release |
| Send with client-side confirmation only | Simple | Relies on the user never choosing always-allow | Confirmation must be enforced in the server |

## Consequences
Claude can triage and summarise but cannot reply. On the VM there is no local way to send at all; future sending needs a delivery path through a device.
