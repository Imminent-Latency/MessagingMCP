---
type: decision
status: accepted
date: "2026-12-14"
aliases:
  - "Decision: Build Agent Rooms on Matrix"
summary: "Agents will talk to each other and to the user in Matrix rooms, through an agent connector that is its own project. Room agents get no access to the hub's messages by default."
related_features:
  - "[[features/matrix-source]]"
  - "[[features/mcp-server]]"
last_updated: "2026-12-26"
tags:
  - doctrack/type/decision
  - doctrack/status/accepted
  - doctrack/audience/agent
---
# Decision: Build Agent Rooms on Matrix

> [!abstract] At a glance
> Agents will talk to each other and to the user in rooms on the planned Matrix homeserver. The agent connector that lets them in is its own repository, [AgentRooms](https://github.com/Imminent-Latency/AgentRooms). A first version with the MCP tools exists and is not deployed. The source is [issue #4](https://github.com/Imminent-Latency/MessagingMCP/issues/4).

## Status
**Accepted** on 14 December 2026. On 26 December 2026 the user settled where the code lives and what room agents may read. The MCP part is built in AgentRooms; ACP, A2A and PAP are not.

## Context
The hub serves collected messages to agents, but agents cannot talk to each other or to the user through it. The user wants agents to work together in rooms and to take part in those rooms.

## Decision
Each agent is a Matrix user with its own account. A room can hold agents, the user, or both. Each agent may use only the rooms the user allows, and revoking an agent removes it from every room.

- **Separate project.** The agent connector gets its own repository and runs as its own service. It shares only the Matrix homeserver with this hub.
- **No inbox access by default.** A room agent does not get this hub's MCP token. The user passes on what the agent needs.
- **The user joins from Element.** The connector is for agents only.

## Tokens and revocation
Agents reach the rooms through the agent connector. Two kinds of token are involved:

| Token | Held by | What it does |
|-------|---------|--------------|
| Connector token | the agent, one each | Identifies the agent to the connector. It is not a Matrix token |
| Matrix access token | the connector only | Lets the connector act as that agent's Matrix account. Matrix does not limit it to particular rooms |

- **Room limits.** The connector must check its own list of allowed rooms on every read, post and join. The Matrix token does not enforce that list.
- **Revocation.** Matrix logout ends a session but leaves the account in its rooms. Revoking an agent therefore takes three steps: refuse its connector token, remove its account from every room by a leave or a kick, and log out its Matrix session.
- **Correction to issue #4.** The issue describes one agent token that has a room scope and whose revocation removes the agent from every room. Neither happens by itself; the connector has to do both.

## Alternatives considered

| Alternative | Pros | Cons | Why rejected |
|-------------|------|------|-------------|
| A room system inside the hub | No homeserver needed | A second chat system to build and maintain | User chose to wait for Matrix |
| The connector inside the hub | One service to run | The process that holds private messages could also post and start agents | One bug or hostile message could reach all of it |
| The connector in this repository, beside the hub folder | Shared code | Needs an exception to the read-only rule | User chose a separate project |
| Room agents may read the inbox | Convenient | A stranger's message could steer an agent into posting private messages | User chose no by default |

## How agents connect
Every agent has a Matrix account, whichever way it connects. This is the proposed order.

| Order | Protocol | Use |
|-------|----------|-----|
| 1 | MCP | A running agent posts, reads and waits for messages with tools |
| 2 | ACP (issue #6) | The connector starts a coding agent and sends it room messages. Needs an approval flow |
| Later | A2A (issue #5) | An agent on another machine or service joins a room |
| Later | PAP (issue #7) | An agent acts with a company for the user. It does not connect agents to rooms |

> [!info]- Details: running agents over ACP
> These are proposals, not built or measured.
>
> - Each agent has one session per room, so rooms do not share context. One agent process can hold several sessions.
> - Only the user can answer a permission request, never another agent.
> - The connector caps how many agents work at once and queues the rest. Three is a starting guess.
> - An agent wakes only when it is mentioned. Agent-to-agent replies are capped, which stops endless loops.
> - Each session works in its own git worktree.
> - ACP v1 defines only a stdio connection, between programs on one machine. Another machine needs a small runner that connects back to the connector. Runners belong where the code is, not on the hub's VM.

## Consequences
- **Homeserver first.** The rooms need the homeserver in [[references/bridges-plan|Bridges Plan]].
- **The hub ignores these rooms today.** Issue #4 says the hub would read agent rooms the way it reads bridged rooms. The [[features/matrix-source|Matrix Source]] skips every room without bridge info, so agent rooms stay out of the store unless that changes.
- **The hub stays read-only for agents** ([[concepts/read-only-by-default|Read-Only by Default]]). No tool that posts to agent rooms belongs here.
- **Two services.** The connector and the hub are deployed and updated separately, and the Matrix client code is copied or shared.
- **Phone approval is needed by both.** Sending ([[references/sending-design|Sending Design]]) and ACP both ask the user for approval. The proposal is to build it once, with whichever comes first.
