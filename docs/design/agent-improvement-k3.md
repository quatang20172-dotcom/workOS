# K3 · Cải tiến có kiểm duyệt

Trang agent giữ hash router B36, thêm bốn tab: Phản hồi, Đề xuất, Bài kiểm tra, Phiên bản.

- Phản hồi: thu thập từ dữ liệu thật bằng nút Làm mới tín hiệu; mỗi mục có nguồn run, loại, lý do, điểm/chi phí/thời gian nếu có. Tạo test từ lỗi thật chỉ dành admin.
- Đề xuất: nút Đề xuất cải tiến gọi AgentRun có phí; hiển thị bài học, hướng dẫn trước/sau; staff có agents.manage duyệt/từ chối. Duyệt chỉ tạo ứng viên.
- Bài kiểm tra: admin nhập đầu vào và rubric, đặt trần USD, chạy theo từng phiên bản; kết quả từng case và trung bình. Phải chạy bản hiện tại và ứng viên trên cùng suite.
- Phiên bản: lịch sử hướng dẫn và bài học; admin đặt ngưỡng (80 mặc định), phát hành sau gate hoặc quay lại bản từng phát hành. Biểu đồ chữ ghi điểm và tỷ lệ lượt cần sửa theo version; dữ liệu cũ không có version hiển thị riêng.

Mọi mutation có trạng thái bận và báo lỗi; tải lại khi xung đột. Nút ẩn khi thiếu quyền. Tab dùng role tab, textarea có nhãn; nội dung dài xuống dòng, layout một cột trên mobile. Không tự động áp dụng kiến thức. Chưa có lịch nền; nút đề xuất là trigger thủ công có thể gọi từ scheduler có phiên staff được ủy quyền.
