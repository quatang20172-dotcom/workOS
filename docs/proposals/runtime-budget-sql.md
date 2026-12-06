# Đề xuất: nhận lượt chạy theo trần USD trong một transaction

**Chưa triển khai.** Không có SQL hoặc migration trong RA1B. Hiện `runAgent` kiểm tra USD trong ứng dụng trước khi gọi `workos_admit_agent_run`. Hàm hiện tại khóa admission và kiểm runtime, lượt đang chạy, lượt/token và phiên bản công việc, nhưng không giữ chỗ USD trong cùng phép kiểm. Hai request có thể cùng vượt qua kiểm tra ngoài transaction.

## Hợp đồng đề xuất

1. Giữ RPC chỉ cho `service_role`; action vẫn xác thực quyền và phạm vi đơn/công việc trước khi gọi. Dưới khóa giao dịch hiện có, đọc lại agent, runtime, cài đặt Studio và công việc. Kiểm tra runtime/cấu hình còn khớp và giữ mọi kiểm tra chống chạy trùng, quyền điều phối và CAS công việc hiện hành. Dùng một thời điểm do DB cấp, chốt tháng UTC và ghi thời điểm đó trên lượt nhận.
2. Trong cùng transaction, dùng số thập phân `numeric` cho USD. Cộng USD hợp lệ đã ghi nhận trong tháng từ `agent-runs` (theo agent và toàn Studio) và `ai-usage-events` (chỉ toàn Studio). Giữ giá 0 hợp lệ, bỏ giá không rõ khỏi tổng, giữ chi phí đã biết của lượt lỗi/hủy. Khoản giữ chỗ đang mở là phần còn lại sau khi trừ chi phí đã ghi nhận của cùng lượt, tối thiểu 0. Không cộng lại cùng một lượt từ hai nguồn.
3. Kiểm số USD giữ chỗ mới là hữu hạn, không âm, hợp lệ với runtime và trần mỗi lượt của cấu hình hiện hành. Giá trị từ action chỉ là đề xuất có thẩm quyền phía máy chủ, không nhận từ browser. Từ chối khi trần dương đã được phân bổ hết hoặc tổng sau khi cấp chỗ mới vượt trần; cho phép vừa khít khi trước đó còn hạn mức. Agent cap và Studio cap là hai quyết định độc lập; Studio chỉ chặn khi bật `aiHardStop`. Giữ các kiểm tra trần AgentRun cũ và mức tối thiểu của provider.
4. Nếu được nhận, ghi run cùng khoản giữ chỗ và chuyển task sang `running` trong transaction. Chỉ gọi provider sau commit, dùng mức cap không cao hơn mức được nhận. Nếu từ chối, không ghi run, không đổi task và không gọi provider; trả mã lỗi cấu trúc để action ánh xạ sang 429, không dựa vào chuỗi lỗi SQL. Phân biệt quota với xung đột/CAS 409. Retry cùng ID không được giữ chỗ hai lần hoặc gửi provider hai lần; nếu kết quả lần gửi không rõ, đối soát bằng ID trước khi retry.

## Mở rộng để bảo đảm toàn Studio

- `workos_admit_agent_run` chỉ bảo vệ đường workforce. Để khóa cả `moduleAI` (chat/kiến thức/bộ nhớ), cần thao tác giữ chỗ riêng cho module dùng cùng khóa ngân sách và cùng cách tính. Nếu chưa có, không quảng bá trần Studio tuyệt đối. Lượt không có trần chi phí từ nhà cung cấp vẫn chỉ bị kiểm theo số đã biết; không thể bảo đảm số tiền cuối cùng của chúng.
- Các thao tác cập nhật chi phí, chốt/giải phóng giữ chỗ và đổi trần phải đồng bộ với cùng khóa hoặc cung cấp snapshot nhất quán. Cập nhật từng phần giảm giữ chỗ tương ứng; chốt và giải phóng đúng một lần. Nếu chưa xác nhận hủy hoặc chưa biết kết quả remote thì đưa vào hàng đối soát; không tự giải phóng chỉ vì timeout. Chốt cách gán tháng cho lượt qua 00:00 UTC và cách tính khoản mở từ tháng trước trước khi rollout.
- Giữ thứ tự khóa cố định; không gọi mạng trong transaction. Chỉ thêm index/rollup nếu đo đạc chứng minh cần thiết. Khi triển khai cần adapter local tương đương để nghiệp vụ/test không khác production.

## Tiêu chí nghiệm thu sau khi triển khai

Hai session đồng thời: chỉ một lượt được nhận nếu tổng hai khoản giữ chỗ vượt trần Studio, kể cả khi dùng agent khác nhau; từ chối không để lại task `running`. Kiểm lại với hai loại nguồn workforce/module, mốc UTC, đúng bằng trần, hard stop tắt, đổi cài đặt đồng thời, chi phí 0/không rõ, cập nhật dở dang và lỗi/hủy không xác nhận. Kiểm quyền `service_role`, retry/CAS, rollback khi lỗi ghi và ánh xạ 429/409. Kiểm bằng Postgres thật trước khi bật.
