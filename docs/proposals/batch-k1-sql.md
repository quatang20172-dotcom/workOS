# K1 — Đề xuất pgvector (chưa tạo migration)

Hiện nguồn và chunk cùng lưu JSON trong `app_docs`, collection `knowledge-sources`; chunk là snapshot của một phiên bản bất biến. Adapter `KnowledgeRetriever` cho phép thay lexical retrieval bằng vector mà không đổi giao diện RPC.

Đề xuất bảng knowledge_sources: id UUID, root_id UUID, version integer, scope, owner_id, customer_id UUID nullable, agent_ids UUID[], kind, title, body, status, created_by, approved_by, updated_at, test JSONB. UNIQUE(root_id, version); trạng thái/approve cần transaction và expected-version CAS. Không sửa/xóa nội dung phiên bản đã tồn tại; sửa tạo dòng mới. Archive head ngăn bản cũ được truy xuất lại.

Bảng knowledge_chunks: source_id UUID FK, idx integer, text, tokens_approx integer, embedding vector (kích thước theo model đã chọn), embedding_model, content_hash; PK(source_id, idx). Index HNSW cosine sau khi đo số lượng; B-tree customer_id/status và GIN agent_ids. Không gửi embedding khi chưa cấu hình provider thật.

Hàm match_knowledge_chunks(query_embedding, authorized_customer_id, authorized_brand_id, agent_id, top_k) chạy server/service-only, top_k giới hạn 10. Lọc approval và phiên bản hiệu lực trước LIMIT; studio chung hoặc đúng customer; brand phải thuộc customer; agent và attachments phải khớp. Không cho client tự nhận danh tính customer. RLS deny browser trên cả hai bảng; chỉ RPC đã xác thực cấp scope. AgentRun lưu source IDs, version và chunk text đã dùng.

Chuyển dữ liệu: backfill từ app_docs, đối chiếu counts/hash, dual-read nội bộ có kiểm soát rồi đổi adapter; không bật vector nếu chưa backfill đủ. Legacy Sales giữ cổng knowledgeVersion/test hiện tại; cần kế hoạch chuyển duyệt và public visibility trước khi dùng nguồn Studio trong widget công khai.

Gate sau này: permission tests cho hai khách/brand/agent, stale approval, concurrent revision, archive, embedding model mismatch, recall benchmark tiếng Việt, explain analyze và rollback về lexical. Đề xuất này không phải SQL đã chạy.
