# OpenClaw and Clawboo connections

Sources reviewed: [Clawboo](https://github.com/clawboo/clawboo) (`apps/web/server/api/runtimes.ts`, `agentChat.ts`, `agents.ts`, `packages/gateway-proxy/src/access-gate.ts`) and [OpenClaw HTTP API](https://docs.openclaw.ai/gateway/openai-http-api).

## Hosting boundary

OpenClaw, Hermes, Codex and Claude Code run on a separate owner-controlled machine. The hosted Studio cannot install CLIs, spawn processes, or reach `localhost` on that machine. Clawboo supplies CLI/ACP execution, native session persistence and local credential management. Studio connects to that service, not to an invented Hermes REST API.

Keep OpenClaw Gateway on loopback/private ingress as required by its security documentation. Use an authenticated, access-restricted HTTPS relay/private ingress reachable by Studio; never expose the raw gateway publicly. Keep Clawboo access authentication and host/origin restrictions enabled. Configure an isolated review-only agent with sensitive tools disabled on the remote host; Studio's text-only instructions do not enforce remote tool permissions. Remote providers may bill usage separately from Lovable AI.

## Deployment bindings

The runtime form accepts Gateway URL, optional port (blank preserves URL port/default 443), OpenClaw execution endpoint, inventory-test endpoint, remote agent ID and a password-masked API token. The test button checks the current unsaved form, including authentication and agent inventory; it does not create a runtime or save credentials. Saved runtimes remain disconnected until a successful check. Endpoints are API paths, not WebSocket URLs or ICMP ping targets.

Tokens are encrypted with AES-256-GCM and runtime-ID binding in the server-only `runtime-credentials` collection. `RUNTIME_CREDENTIAL_ENCRYPTION_KEY` is app-generated and never shown. Snapshots and save responses include only `hasToken`, never plaintext or ciphertext; a blank token preserves the stored key on the same host, while a changed host/platform requires a new token. Tokens never enter localStorage. DNS checks reject private/reserved results before outgoing requests; redirects are disabled. This is defense-in-depth, not DNS pinning against a malicious owner-controlled rebinding domain.

Legacy deployment-managed server settings remain fallback when no per-runtime URL is configured; never `VITE_` values or browser storage:

| Runtime | HTTPS destination | Credential |
| --- | --- | --- |
| OpenClaw | `OPENCLAW_BASE_URL` | `OPENCLAW_GATEWAY_TOKEN` |
| Hermes/Codex/Claude Code/Clawboo Native | `CLAWBOO_BASE_URL` | `CLAWBOO_ACCESS_TOKEN` |

Clawboo's current access gate uses the `clawboo_access` cookie, not a guessed bearer header. For deployments requiring additional proxy identity/credentials, configure and verify that ingress before activation; do not disable access restrictions. The owner still supplies a reachable, protected host and its issued token. Publish the app to deploy its encryption secret before configuring production runtimes.

## OpenClaw

Enable `gateway.http.endpoints.chatCompletions.enabled` on the remote host. Studio checks `/v1/models` for the selected `openclaw/<agentId>`, then dispatches a non-streaming `/v1/chat/completions` request. Gateway shared-secret access is operator-level, so restrict the upstream agent's tools and ingress. A separate Studio run ID isolates sessions. This HTTP API has no documented remote cancel call: Studio discards canceled results, but the owner must stop/check the remote execution; charges may continue.

## Clawboo

Install/configure the chosen runtime and create its agent in Clawboo. Choose that platform and its exact agent ID in Studio. Connection checks use `/api/runtimes` (ready state) and `/api/agents` (source ownership). Dispatch opens `/api/agents/:id/chat/stream`, waits for a fresh cursor, then sends `/api/agents/:id/chat` with a unique entry ID. Only committed assistant messages after this user entry are retained. Stop uses `/api/agents/:id/chat/stop`; failures warn that remote execution needs inspection. Studio never installs a runtime or sends provider keys to the remote service.

## Current limits

- Each runtime supports its own host, port, API paths and encrypted credential.
- Runs are explicit, reviewable text tasks, not automatic order fulfillment.
- Calls time out after 110 seconds, and failed calls are never silently retried or rerouted to Lovable.
- Clawboo personal chat is a shared persistent remote session. Use dedicated agents for Studio and avoid sending concurrent requests from another client. Local run checks prevent ordinary duplicate clicks but are not a distributed remote lock.
- Connection and protocol tests use simulated HTTP responses; end-to-end remote execution remains unverified until an owner-controlled host is connected.