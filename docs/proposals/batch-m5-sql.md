# M5 — Atomic chat persistence proposal

M5 does not require a migration for same-process replay. Messages and chat-generated quotes use stable IDs in existing `app_docs`; message JSON records the draft ID. A customer-scoped server queue serializes lookups and writes in one process. Existing outbox IDs deduplicate notification events.

For multi-worker production, add an authorized transaction that claims a scoped draft ID and inserts the conversation (resolving any legacy duplicate conversations), messages, optional quote and outbox event together. Lock by customer, recheck permissions and original draft identity, and return the committed messages on conflict. Do not call providers from the transaction. Verify simultaneous requests hitting separate workers, failure after each write, and replay after the response is lost. Keep notification delivery separate and use provider idempotency keys where supported.

AI execution is another transaction boundary: persist a dispatch intent with a unique order/version key in the revision transaction, then have a worker claim it. The provider may still need its own idempotency key for a lost response after dispatch.
