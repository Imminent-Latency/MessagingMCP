---
type: decision
status: accepted
date: "2026-12-12"
related_features:
  - "[[features/hub-runtime]]"
  - "[[features/companion-ingest]]"
  - "[[features/mcp-server]]"
last_updated: "2026-12-12"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
aliases:
  - "Decision: Publish with Tailscale Serve"
summary: "Bind the hub to loopback and publish it with tailscale serve --bg 8765, which serves https://hub.<tailnet>.ts.net with a certificate Tailscale obtains and renews."
---
# Decision: Publish with Tailscale Serve

## Status
**Accepted**

## Context
The hub speaks plain HTTP. iOS blocks plain HTTP unless the app declares an App Transport Security exception, and the first design bound the hub directly to the VM's Tailscale address.

## Decision
Bind the hub to loopback and publish it with `tailscale serve --bg 8765`, which serves `https://hub.<tailnet>.ts.net` with a certificate Tailscale obtains and renews. The iPhone app and Claude use that HTTPS URL. Funnel (public exposure) and OAuth for claude.ai are ruled out for now; the user wants to confirm that collection works first, and may later move the hub off the home network (for example to Fly) to limit the blast radius.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| Plain HTTP on the Tailscale IP with an ATS exception | No certificate setup | Exception in the app; hub bound to an address that may not exist at boot | User chose HTTPS |
| Tailscale Funnel with OAuth | claude.ai and mobile could connect | Publishes the hub to the internet | Not until collection is proven |

## Consequences
The tailnet needs MagicDNS and HTTPS certificates enabled, and the machine name appears in public Certificate Transparency logs. The hub no longer depends on the Tailscale address existing at start-up. Clients no longer need `--allow-http`. See [[concepts/tailnet-only-exposure|Tailnet-Only Exposure]] and [[references/vm-setup|VM Setup]].
