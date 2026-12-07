# Proofing v2

Bản nháp → QC nội bộ → mở vòng khách → khách quyết định. Mỗi tầng hiện người giữ việc, hạn phản hồi và cảnh báo quá hạn. Nhân sự mở vòng/đổi hạn; khách không thấy ghi chú QC.

Revise: thanh chọn hai phiên bản → hai khung tệp thật cạnh nhau → với ảnh có thêm chế độ kéo thanh phân cách → ghi chú → Duyệt / Duyệt kèm sửa nhỏ / Yêu cầu sửa. Khung không hỗ trợ nhúng cung cấp liên kết mở tệp. Không thay ảnh bằng artwork minh họa trong phần so sánh.

Nút ghi khóa khi đang lưu; lỗi hiển thị bằng role=alert; quyết định thành công tải lại snapshot. Vòng đã quyết định chỉ xem. Sửa nhỏ lưu pending để Studio xác nhận trước khi hứa miễn phí. Bình luận cũ không có round vẫn giữ nguyên.

## Proof upgrade · 2026-12-07 (website capture, video frame drawing, PDF pages)

- **Website "Chụp trang"** (`proofCapture.captureProofPage`): staff, the customer owner (Revise) or a guest link capture a public
  http(s) URL at Desktop 1280 / Tablet 768 / Mobile 360 through Firecrawl (`FIRECRAWL_API_KEY`, direct API or the Lovable
  gateway when `LOVABLE_API_KEY` is set). Without a key the action answers in Vietnamese and the UI switches to
  `uploadProofPageCapture` (reviewer uploads a full-page screenshot of that URL). SSRF guard: http/https only, no
  credentials, ports 80/443, no localhost / internal suffixes / private or literal IPs, then a DNS check (`verifyRuntimeHost`)
  before Firecrawl; the returned image is fetched with `redirect: 'error'`, size-capped (10 MB) and header-checked.
  Rate limit: 8 per order / 10 min, 60 per hour globally, plus the `rpc:proof-capture` IP bucket. Customers and guests may
  only capture hosts already under review on the order.
- The capture is stored as an `order-assets` **preview image** of the version under review (or the next draft when staff
  add it during production) with `source: 'page-capture'` and `capture { pageUrl, preset, viewportWidth, width, height, method }`.
  Marks on it are ordinary image marks; their `proof` adds `fullPage: true`, `imageHeight`, and `scrollY` is derived from y
  (CSS px from the top of the page) — nothing is typed by hand. The live iframe mode stays.
- **Video**: the paused frame uses the same tools (pin, region, arrow, pen, text, highlight, rect). Marks are `kind:
  'timecode'` with `timeSec` (+ optional `endSec`), optional `region {width,height}` and `region.proof.shape`; they show only
  within ±0.75 s of `timeSec` (or `timeSec..endSec`). Selecting a comment seeks and shows the drawing.
- **PDF**: pages are page images (`source: 'pdf-page'`, `pdfAsset`, `page`) rendered server-side with `pdftoppm` when the
  host has poppler, otherwise uploaded by staff ("Tải ảnh từng trang"). Marks keep `assetId` = the PDF, `page`, and %
  coordinates on that page. Without page images reviewers see the PDF viewer and leave a page-level comment.
- **No SQL change.** Migration 0012 (`workos_decide_guest_review`) copies `annotation.region` (including `proof`) verbatim,
  accepts `page` for PDFs and validates timecodes for videos, so the new fields fit its JSON payload. The client never
  sends `kind: 'region'` for video marks (the region box rides along a `timecode`). `review-comments.page` is a JSON field
  in `app_docs`, declared in the collection config only.
