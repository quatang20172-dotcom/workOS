# Supervised agent workforce — phase 1

## Mission
Accept business/shop work through chat; the owner supervises execution, reviews deliverables and teaches agents from corrections. Skills and MCP tools must become executable, scoped capabilities, not only prompt labels.

## GBrain research
Reviewed [garrytan/gbrain](https://github.com/garrytan/gbrain) at commit `ab0882b1208a471fcaf2007e8cacc39511f96e23`.
- Adopted persistent evidence-linked proposals, approved-only reuse and withdrawal. This is external-memory learning, not model weight training.
- GBrain combines file-backed Markdown and database state; a Git export is not a complete backup. See [system of record](https://github.com/garrytan/gbrain/blob/ab0882b1208a471fcaf2007e8cacc39511f96e23/docs/architecture/system-of-record.md).
- Its proposals and extraction review are distinct mechanisms, not a universal human-review guarantee. Studio deliberately requires review of every lesson before reuse.
- A future GBrain connection should be a narrow authenticated remote client; do not embed its daemon/filesystem/database stack into the app or assume source labels alone isolate tenants. See [thin-client architecture](https://github.com/garrytan/gbrain/blob/ab0882b1208a471fcaf2007e8cacc39511f96e23/docs/architecture/thin-client.md).

## Implemented
- Runtime & agent and Agent center include Memory & training: direct lesson proposals, completed-run selection, optional authorized order linkage, AI draft from a specialist correction, approval/rejection and withdrawal.
- Lessons preserve author, reviewer, source run, source comment IDs and customer/order scope. Text is immutable; a correction creates a new proposal.
- Customer scope derives from server-read evidence, never a submitted customer ID. Only approved lessons for the selected agent and matching order customer enter a run. Unscoped runs exclude all customer-specific lessons.
- Runs store the actual selected lesson text and IDs. Later withdrawal affects future jobs, not historical execution.
- Context is bounded to eight recent approved lessons. This first phase does not implement semantic search, autonomous memory capture, automatic consolidation, evaluation-based promotion or external GBrain hosting.
- Existing safety restrictions remain: output awaits human review; no automatic sending, deletion, payments or publishing. External runtimes still require their own tool restrictions; prompt restrictions are not an OS sandbox.
- Fixed Worker-incompatible redirect mode in runtime and DNS calls; explicit redirects are rejected without forwarding credentials.

## Validation
- 29 focused tests passed, including customer isolation, approved-only recall, specialist approval denial, provenance ownership and redirect rejection.
- Authenticated Studio browser flow: propose → approve → real Lovable AI run returned `MEMORY_REVIEW_OK` based on the lesson → withdraw → reload confirmed withdrawal. Desktop and 390px mobile inspected, no horizontal overflow. Temporary lesson removed; real run usage/history retained.
- Build log reports success. OpenClaw redirect fix is covered by tests; the remote host was not revalidated in this pass. AI lesson drafting itself has not yet had a browser end-to-end check.

## Ordered next stages — not implemented
1. Chat-to-work: persist brief, link conversation/order/run, supervised scheduling with atomic run/budget reservation, checkpoints and safe retries.
2. Executable skills and MCP clients: scoped capability registry, per-agent grants, allowlisted hosts, credential isolation, human approval of consequential tools and tool-call audit. This is a remote-service client task, not exposing this app's MCP server.
3. Richer learning: capture approved review diffs, relevance retrieval, conflicting/superseded lessons, customer deletion/retention policy and quality evaluation before automatic consolidation.
4. Optional external GBrain adapter after tenant-isolation/auth/transport tests and a configured host. Messaging and payment channels still require owner service authorization.

This pass updates the preview; the published app needs republishing.

## Supervised chat and tool execution — November 14
- Customer chat now creates persistent work requests linked to the existing conversation. Studio assigns an agent, adds guidance, executes a draft, edits/approves the result and explicitly hands it back into chat. Unapproved content and internal guidance are excluded from customer responses.
- Dispatch serializes admission and checks current agent/runtime, monthly usage and task state. Handoff inserts a single chat message and advances the request atomically. Token limits remain admission checks on reported usage, not hard provider-output caps.
- Lovable AI agents can discover/inspect/call granted remote MCP tools, load Studio-authored procedural skills, and recall approved customer-isolated lessons. Read-only operation must be both manually granted and currently annotated read-only; other operations need exact-argument approval. Failed/ambiguous calls are never automatically retried. External OpenClaw/Clawboo tools remain controlled by their host, not by Studio's MCP grants.
- Connections support HTTPS Streamable HTTP with encrypted bearer keys or no authentication; OAuth is not implemented. No external gbrain daemon was installed. Gbrain-inspired local recall uses lexical relevance, reviewed-only evidence and persisted recall output, not embeddings or model training.
- Authenticated browser validation passed: request → assign → guidance → real draft → human approval → chat delivery → customer reload. A second real run loaded the assigned skill and returned its required phrase; recall calls and skill text were saved in the audit. Customer could not read the draft before handoff; 390px mobile had no horizontal overflow. Temporary test requests/skills/messages/runs were removed.
- Public Microsoft Learn MCP probe failed with `fetch failed`; external MCP execution and tenant-isolated external gbrain recall remain unverified and require a reachable authorized server. Client/grant/approval behavior has focused mock coverage, which is not a live-server verification.
- Long-running runs still use the existing request/response execution path; durable background resume and browser token streaming are not implemented here. Republish before using this revision on the published app.