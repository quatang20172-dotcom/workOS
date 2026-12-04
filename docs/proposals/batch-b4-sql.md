# B4 · Đề xuất giao dịch duyệt nguyên tử (chưa được phê duyệt)

Không sửa hoặc thực thi migration. Collection app_docs và API chỉ đọc trong patch chạy không cần SQL mới. Các action ghi chưa triển khai.

## Vì sao cần quyết định của Long

Hai request đọc cùng vòng pending rồi gọi payload.update độc lập đều có thể ghi event/comment và tăng lượt sửa. Khóa trong bộ nhớ không bảo vệ nhiều worker. Chỉ CAS trên review-rounds vẫn để lại cửa sổ lỗi: CAS thành công nhưng cập nhật order hoặc tạo comment thất bại; retry thấy vòng đã quyết định nhưng đơn chưa chuyển.

Cần phê duyệt giao dịch bao trùm review-rounds + orders + review-comments, không chỉ whitelist. Phần ghi sẽ được nối sau khi SQL và local adapter có cùng hợp đồng.

## Thay đổi CAS tối thiểu để xem xét

Đây là SQL đề xuất thay cho định nghĩa hiện tại ở migration 0007; không phải migration đã áp dụng. Giữ toàn bộ whitelist hiện hữu, thêm review-rounds. Không tự thêm orders vào CAS tổng quát.

```sql
CREATE OR REPLACE FUNCTION public.workos_compare_document(
  p_collection text, p_id text, p_expected jsonb, p_next jsonb
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF p_collection NOT IN (
    'partner-offers','agent-configs','runtime-configs','agent-runs',
    'sales-workspaces','work-requests','agent-tool-grants','agent-skills',
    'mcp-connections','tool-calls','sales-invoices','review-rounds'
  ) THEN
    RAISE EXCEPTION 'Unsupported collection';
  END IF;
  UPDATE public.app_docs
  SET data = p_next - 'id', updated_at = now()
  WHERE collection = p_collection AND id = p_id AND data = p_expected - 'id';
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.workos_compare_document(text,text,jsonb,jsonb)
  TO service_role;
```

## Hợp đồng giao dịch cần bổ sung

Đề nghị RPC service-only workos_decide_review_round(p_round text, p_expected jsonb, p_actor text, p_decision text, p_note text). Đây là đặc tả, chưa có implementation SQL:

1. Server xác thực tài khoản active, membership và quyền tầng trên đơn trước khi gọi. Hàm kiểm tra lại order/version/stage/status từ dữ liệu đã khóa; không nhận usedRevisions/events từ trình duyệt.
2. Lấy order ID từ vòng, khóa advisory theo order, rồi khóa orders và review-rounds theo cùng thứ tự ở mọi RPC.
3. So sánh version của vòng với version hiện hành của đơn; từ chối đơn đã hủy/kết thúc hoặc vòng cũ. Chỉ nhận ba quyết định hợp lệ. internal_qc chỉ nhận approved hoặc changes_requested.
4. Quyết định giống trạng thái cuối hiện có: trả kết quả đã lưu, không append event/comment hoặc tăng lượt sửa. Quyết định khác: conflict.
5. Với pending, kiểm tra expected; minor changes bắt buộc note; changes_requested ở tầng client kiểm tra includedRevisions + extraRevisions - usedRevisions > 0.
6. Một transaction ghi quyết định/actor/thời gian, tạo comment gắn round cho minor changes, tăng usedRevisions đúng 1 chỉ với client changes_requested, chuyển jobState và append một event có roundId. Nếu bất kỳ bước nào lỗi, rollback tất cả.
7. Quyết định approved_with_changes cho phép đơn đi tiếp nhưng cần trạng thái Studio chấp thuận sửa miễn phí. Chưa có field/API cho sự chấp thuận này trong patch; cần chốt trước khi nối UI.
8. RPC mở vòng cần cùng khóa order: internal_qc trước, client chỉ sau QC approved cùng version; ID xác định theo order/version/stage để retry không sinh vòng trùng.
9. setReviewDue cũng dùng cùng khóa, chỉ staff có work.manage/approvals.manage; validate ISO date, không cho sửa round đã kết thúc, ghi event nếu đổi hạn.
10. REVOKE PUBLIC/anon/authenticated; GRANT service_role. Local backend phải thực hiện tương đương trong một thao tác lưu, không giả lập bằng các update rời.

## Kiểm chứng trước khi mở tính năng

- Hai quyết định giống nhau đồng thời: một event, một comment nếu cần, một lượt sửa.
- Hai quyết định khác nhau: đúng một thắng, request còn lại conflict.
- Gây lỗi giữa các bước: không có ghi một phần; retry phục hồi được.
- Mở vòng client đồng thời với thay version/QC: không mở sai phiên bản.
- Chạy cùng bộ test trên local adapter và PostgreSQL; kiểm tra grants.
- SQL chưa được kiểm cú pháp hoặc chạy trên DB trong run này.
