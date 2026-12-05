# Email vận hành · G2

## Cấu hình hiện tại

Render đã có `RESEND_API_KEY`, `NOTIFICATION_EMAIL_PROVIDER=resend`, `NOTIFICATION_EMAIL_FROM="AI Studio <onboarding@resend.dev>"` theo bàn giao của Long. Batch này không đọc hoặc thay đổi env production. Miền thử chỉ gửi tới email chủ tài khoản Resend; admin phải dùng đúng email đó khi “Gửi thử”. “Đã cấu hình” chỉ xác nhận biến môi trường hợp lệ, không xác nhận DNS, quyền gửi, hộp thư nhận hay API key còn hoạt động.

Liên kết ứng dụng lấy từ `APP_URL`, dự phòng `RENDER_EXTERNAL_URL` (Render tự cấp) rồi `SITE_URL`. Nên đặt `APP_URL=https://<host-public>` làm URL chuẩn, không chứa thông tin đăng nhập. Thiếu URL hợp lệ thì giữ email ở “Chưa cấu hình”, không gửi email thiếu đường dẫn. Không đặt API key trong biến `VITE_*`.

Trong Admin → cài đặt → Hàng đợi thông báo, giữ email của sự kiện bật, chọn “Email”, bấm “Gửi thử”. Server lấy người nhận từ admin đang đăng nhập; client không chọn email người khác. Người dùng/kênh tắt vẫn bị chặn kể cả thử. Xem trạng thái outbox và log Resend; “Đã tiếp nhận” chưa chứng minh thư đến inbox.

## Xác minh miền và chuyển FROM

1. Trong Resend → Domains → Add Domain, thêm miền sở hữu, nên dùng subdomain như `notifications.example.com`; chọn region phù hợp.
2. Mở Records và sao chép **đúng tên, loại, giá trị, priority** do Resend sinh vào DNS. Không dùng giá trị minh họa làm cấu hình thật.
   - DKIM: TXT tại selector `_domainkey` hoặc CNAME theo dashboard.
   - SPF/Return-Path: TXT SPF và MX tại subdomain Return-Path (thường `send`), hoặc cấu hình CNAME mà dashboard cung cấp. Không tạo hai TXT SPF tại cùng một tên; không thay MX nhận thư của miền gốc bằng MX Return-Path.
   - Nếu dùng Cloudflare, để bản ghi CNAME xác minh ở DNS only, không proxy.
   - Thêm DMARC tại `_dmarc.<sending-domain>` theo chính sách doanh nghiệp; có thể bắt đầu `v=DMARC1; p=none`, theo dõi trước khi siết chính sách. Không ghi đè bản ghi DMARC đang có một cách tùy tiện.
3. Đợi trạng thái Verified; DNS có thể mất tới 72 giờ. Nếu chỉ verify subdomain thì FROM phải thuộc đúng subdomain đó.
4. Đổi Render `NOTIFICATION_EMAIL_FROM` thành `AI Studio <hello@notifications.example.com>`, giữ provider=resend. Redeploy để tiến trình nhận env mới; mã nguồn không đổi. Không thay FROM/APP_URL khi còn request retry chưa đối soát: Resend yêu cầu cùng idempotency key đi với cùng request.
5. Gửi thử tới admin, rồi smoke người nhận ngoài tài khoản chủ sau khi miền Verified. Xem bounce/spam và Resend logs. Không có xác minh hoặc gửi thư thật trong sandbox này.

## Retry và chống trùng

- Timeout 15 giây áp dụng cho fetch và đọc body. Email timeout/lỗi mạng, HTTP 429/5xx dùng cùng outbox ID làm `Idempotency-Key`; tối đa 5 lần tổng cộng, backoff 1/2/4/8 phút giữa các lần; không retry ngay trong adapter. Worker định kỳ hiện hữu phải chạy để hàng đợi tiếp tục tiến triển.
- HTTP 4xx còn lại và email người nhận không hợp lệ: `failed`, lý do tiếng Việt, `retryable=false`, không tự động hoặc thủ công gửi lại hàng đó. Sau khi sửa cấu hình, tạo yêu cầu thử mới; không xóa hàng lỗi để giả lập thành công. Nội dung lỗi provider không được lưu vì có thể chứa dữ liệu riêng.
- Resend giữ khóa chống trùng 24 giờ. Sau 23 giờ từ lần thử đầu, hàng đã thử được giữ `uncertain` để đối soát, tránh replay sau khi khóa hết hạn. Tiến trình chết ở `sending` vẫn theo cơ chế đối soát sẵn có. Dữ liệu cũ thiếu mốc thử đầu dùng createdAt để chặn bảo thủ.
- Sự kiện hiện hữu giữ nguyên; thêm `deposit_confirmed` khi đơn đã ra khỏi chờ cọc và paid>0, `revision_requested` khi vòng client hiện tại yêu cầu sửa. Không suy diễn yêu cầu sửa QC nội bộ cho khách. Reconciliation có thể phát hiện các đơn cũ đủ điều kiện; cần rà các kênh trước khi bật worker production nếu không muốn gửi thông báo lịch sử.
- HTML tiếng Việt escape nội dung người dùng; text giữ nguyên văn bản; link chỉ đi tới app origin cấu hình, không nhận URL ngoài từ payload. Review ready dùng `draft_pending`; delivery dùng `order_completed` và vẫn qua quyền tải tệp trong ứng dụng.

## Supabase SMTP và đặt lại mật khẩu

Email reset/confirm do **Supabase Auth** gửi; không đi qua outbox API Resend. Việc đặt env Resend ở Render không tự cấu hình SMTP cho Supabase.

Sau khi verify miền, người vận hành cấu hình Supabase → Authentication → Email/SMTP (tên mục có thể khác theo dashboard):

| Trường | Giá trị |
| --- | --- |
| Host | `smtp.resend.com` |
| Port | `465`, implicit SSL/TLS |
| Username | `resend` |
| Password | API key Resend, nhập riêng trong secret UI |
| Sender address | Địa chỉ tại miền đã Verified |
| Sender name | `AI Studio` |

Kiểm tra Site URL là URL public, redirect allowlist chấp nhận `https://<host>/?reset=1` và `https://<host>/?reset=1#/dat-lai-mat-khau`. Query `reset=1` giữ màn recovery khi Supabase dùng fragment chứa token thay cho hash route. Khi SDK xác nhận session, UI chuẩn hóa về `#/dat-lai-mat-khau`; không lưu/log token. Link cũ `/?reset=1` vẫn hoạt động. Màn đặt lại yêu cầu mật khẩu >=8 ký tự và hai ô khớp, xử lý lỗi mạng/hết hạn, sau thành công đăng xuất để đăng nhập mới; bố cục lề 16px trên mobile 360px.

“Quên mật khẩu?” trả thông báo trung tính với email tồn tại/không tồn tại và các lỗi provider có thể tiết lộ tài khoản; lỗi giới hạn/mạng vẫn có phản hồi thử lại. Điều này không xác nhận thư đã được gửi. Sau khi SMTP và luồng confirm/reset hoạt động thật mới bật Confirm email (tức tắt `mailer_autoconfirm` trong cấu hình tương ứng). **Batch không thay auth settings, SQL, migration hay dependencies.** Kiểm tra tài khoản mới phải xác nhận email; tài khoản cũ, reset, expired link, mobile 360px trước khi thay chính sách production.

## Nguồn chính thức (đọc ngày 2026-12-05)

- [Resend: thêm miền, DNS DKIM/SPF và DMARC](https://resend.com/docs/dashboard/domains/add-domain)
- [Resend: SMTP, cổng 465, username resend](https://resend.com/docs/send-with-smtp)
- [Resend: Idempotency-Key giữ 24 giờ](https://resend.com/docs/dashboard/emails/idempotency-keys)
