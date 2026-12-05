# M1 — Deliverable discussion

Goal: customers and staff identify changes on real previews, discuss each pin, then send one revision request.

Flow: select preview → tap a pin / drag a box / use “Thêm ghi chú” and percentage inputs → write a note → discuss → resolve or reopen → send the revision batch. Website proofs use an explicitly entered HTTPS URL, sandboxed viewport, manual scroll reference and uploaded screenshot fallback. Cross-origin embedding cannot be reliably detected by JavaScript; always offer the fallback.

```mermaid
flowchart LR
  Preview --> Pin --> Discussion --> Revision
  Website --> Iframe
  Iframe --> Screenshot
  Screenshot --> Pin
  Discussion --> Resolved --> Discussion
```

Desktop wireframe: [preview + viewport toolbar] [Trao đổi: all/open/resolved; numbered threads; composer].
Mobile 360px: preview above; expandable bottom discussion sheet; 44px buttons; safe-area padding and bounded scrolling. Composer remains in normal keyboard-visible flow and sticky at the sheet bottom.

States: loading preview, signed URL error with retry, no previews, no notes, iframe unavailable with explicit screenshot upload, saving, server rejection with draft retained. No claim that iframe load means successful embedding.

Copy: “Thêm ghi chú”, “Trao đổi”, “Đang mở”, “Đã đóng”, “Mở lại”, “Gửi yêu cầu chỉnh sửa (n ghi chú)”. Address the reader as “bạn”.

Accessibility: percentage inputs provide keyboard alternatives to every gesture; named pin buttons; visible focus; live reply count; no forced focus or disabled browser zoom; sandbox excludes same-origin, popups and top-navigation. Coordinates measure the actual rendered image rectangle; image scales proportionally at every zoom level.
