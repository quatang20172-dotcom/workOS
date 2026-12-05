# B25 — customer notifications (no SQL shipped)

**Status:** proposal only. B25 shipped without any migration.

## What B25 did
Customer bell notifications were client-only (`notify()` in `legacy/store.tsx`) and were created only by the
chat intake path, so a quote created from "Đặt việc" never reached the bell. There is no notifications
collection on the server.

B25 derives customer notifications from the snapshot on every sync (`legacy/lib/derived-notifs.ts`):
quote sent → "Báo giá … đã sẵn sàng · giá", draft waiting for review, input required, deposit/final payment due,
delivered. Ids are deterministic (`d:quote:<code>`, `d:order:<code>:<state>`), so they do not duplicate,
and "Đánh dấu tất cả đã đọc" is remembered per customer in `localStorage` (`workos:notif-read:<customerId>`).

## Limits of the derived approach
- Read state is per device/browser.
- No history: a notification disappears once its state passes (e.g. a quote is accepted).
- Staff-side events (a staff message, a requote) only appear if they change quote/order state.

## Proposal (needs Long's OK)
A server collection `notifications` in the existing `app_docs` JSON table (payload-lite collection, no new SQL
table needed) with fields `{ customer, kind, ref, text, href, readAt }`, written from `persistQuote`,
`persistStaffQuote`, review-round decisions and payment confirmations, plus `markNotificationsRead`.
If a dedicated SQL table is preferred instead, it would be migration `0009_notifications` with an index on
`(customer, created_at desc)` and RLS denying client access (all reads through `rpc.functions.ts`).
