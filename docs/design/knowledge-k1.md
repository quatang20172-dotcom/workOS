# K1 — Thư viện kiến thức

Mục tiêu: Studio duyệt từng phiên bản trước khi agent sử dụng. Khách chỉ quản lý tài liệu của mình.

```mermaid
flowchart LR
  A[Dán văn bản / URL HTTPS / tệp TXT, MD] --> B[Đề xuất mới]
  B --> C[Xem chunk và thử câu hỏi]
  C --> D[Studio duyệt hoặc từ chối]
  D --> E[Truy xuất theo khách, thương hiệu, agent]
  E --> F[Kết quả có source ID và phiên bản]
```

Wireframe:
- Studio AI → Kiến thức: bộ lọc phạm vi / agent / trạng thái; nút Làm mới.
- Form: tiêu đề, phạm vi, chủ sở hữu, agent đính kèm, loại, URL hoặc văn bản/tệp.
- Danh sách: tiêu đề · phiên bản · trạng thái; mở xem chunk; Tạo phiên bản; Thử nguồn; Duyệt / Từ chối / Lưu trữ.
- Thử truy xuất: câu hỏi + customer ID + brand ID + agent ID → các chunk có điểm, nguồn và phiên bản. Đây là kiểm tra truy xuất, không phải bằng chứng AI trả lời đúng.
- Portal khách: “Kiến thức thương hiệu”, chỉ customer/brand thuộc chính khách; mọi bản mới chờ duyệt.
- Chi tiết agent: tab “Kiến thức”, liệt kê nguồn áp dụng/đính kèm; tài liệu khách chỉ vào run có đúng customer/brand.

Trạng thái: “Đang tải…”, “Chưa có tài liệu.”, lỗi RPC có nút Làm mới; vô hiệu nút khi đang ghi. PDF chưa có parser: hiển thị rõ chỉ nhận văn bản trích xuất, không nhận PDF nhị phân.
Accessibility: label cho input/select, role alert/status, details/summary bằng bàn phím, văn bản wrap, layout một cột trên mobile. Dùng Btn và token hiện hữu; không render HTML nguồn.
