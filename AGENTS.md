<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## WorkOS / AI Studio (ported from Figma Make)
- Emit privacy-safe workflow events in existing client success handlers, never render, to count completed actions.
- Server-only memberships scope operator work; auth scopes shop invoices.
- Dashboard counts timestamped message/file-verified deliveries once per work item in Vietnam time; credit and run counts stay separate.
- The app UI lives in `src/workos/legacy` (hash-routed, client-only, mounted at `/`); keep it as the source of truth for screens instead of re-splitting into TanStack routes, because it is a verbatim port of the user's Figma Make design.
- All data goes through `src/workos/rpc.functions.ts` → `src/workos/server/actions/*`; the browser never queries tables directly (`app_docs`/`app_globals` have no client grants), so access rules stay in one server place.
- `src/workos/server/payload-lite.ts` reimplements the original CMS semantics (collection/field access, beforeChange hooks, defaults, relations) over the `app_docs` JSON table; change business rules in `src/workos/server/collections/*`, not in the engine.
- Identity: Lovable Cloud auth user id == `users` doc id; the first profile created becomes `admin`, later ones `customer`.
- AI calls run server-side inside `src/workos/server/actions/*` (e.g. aiFeedback.ts) via raw streamed fetch to the Lovable AI Gateway Responses API, so the key never reaches the browser and they reuse the existing rpc auth.
- The browser store starts from `blankDB()` (no prototype seed) and is filled only from the server snapshot, because prototype demo data must never appear in the real app.
- Login navigation uses the authenticated server's returned role, not the chosen login page; staff snapshots clear customer session flags so stale customer URLs cannot trigger customer onboarding for staff. Server actions remain the authority for access.
- The four completed modules use dedicated validated RPC actions and document collections; partner membership is a separate server-only collection, because partners must never inherit customer or staff access from browser state.
- Production agent runs explicitly dispatch to the selected Lovable AI, OpenClaw HTTP, or Clawboo personal-chat runtime and persist reviewable output; prototype timers never advance orders because simulated progress and charges are not execution.
- External runtimes support per-runtime HTTPS hosts, ports and API paths; credentials are encrypted in a server-only collection with an app-managed key and never returned to the browser, with DNS address screening and no redirects because connection settings must not expose tokens or internal networks. Legacy deployment bindings remain a fallback.
- Clawboo hosts CLI/ACP processes outside the Worker because subprocess runtimes cannot run on the hosted app.
- New module AI calls use request-scoped AI SDK Responses helpers with persisted gateway access blocks, because new work must stop across reloads after credit or provider denials; existing raw-feedback calls stay unchanged.
- Runtimes hold only infrastructure connection settings; agent identity (name, role, remote agent ID, prompt, skills) lives on agent configs that select a runtime, so one gateway can serve many agents. Legacy runtime-level agent IDs are read only as a fallback.
- Shop staff are owner-invited accounts linked through a server-only `shop-memberships` collection and only see leads assigned to them, because buyer phone numbers must stay within the shop.
- Service-only SQL functions settle final credit atomically and compare partner documents before updates; callers authorize first, because concurrent requests must not double spend or overwrite another transition.
- Partner assignments snapshot payout terms and append deliveries; provider usage records its source and monthly aggregates include all runs, because profile changes and display limits must not rewrite financial history.
- Business snapshots remain in memory rather than browser storage, because shared devices must not retain customer conversations or financial records after sign-out.
- Service codes are extensible across the catalog and snapshots, with validated server-side creation and generic QC fallback, because new services must retain their identity through quotes and orders.

- Runtime inventory checks never imply inference readiness; validate generation responses and stop acknowledgement, and never retry ambiguous generation failures, because remote work may outlive the caller.

- Order artifacts live in a server-only upload collection; dedicated actions issue short-lived URLs after ownership, draft-approval and full-payment checks, because previews and originals have different entitlements.
- Agent learning is stored as immutable server-only proposals with provenance; only reviewed lessons enter agent-scoped runs, customer lessons require a matching authorized order, and runs snapshot the selected lessons so later reviews cannot rewrite execution history.
- Chat work requests use server-owned customer/conversation links and atomic dispatch/handoff; customers see only delivered output, because draft approval must never be bypassed by chat access.
- Managed tool execution uses request-scoped AI SDK MCP clients with encrypted connection keys, capability grants, exact-argument approval and immutable call evidence; external runtimes enforce their own host-side tools, because prompt instructions are not a sandbox.
- Only the exact official Microsoft Learn HTTPS MCP endpoint may skip external DNS screening; custom hosts still fail closed when DNS verification is unavailable, because provider availability must not open arbitrary network access.
- Reviewed memory recall ranks authorized lessons by task relevance and records recalled text; optional gbrain services are remote MCP clients rather than embedded daemons, because hosted execution has no persistent local brain filesystem.

- External REST adapters share agent grants and immutable call evidence with MCP; costs snapshot per-step token pricing as estimates, never balances or cash, because connector authorization and billing units must remain explicit.
