create table public.app_docs (
  collection text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (collection, id)
);
grant all on public.app_docs to service_role;
alter table public.app_docs enable row level security;

create table public.app_globals (
  slug text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
grant all on public.app_globals to service_role;
alter table public.app_globals enable row level security;

insert into public.app_docs (collection, id, data) values
('services','svc-logo','{"code":"logo","name":"Logo tối giản","shortName":"Logo & nhận diện","description":"Logo vector, bản đen trắng và biểu tượng, dùng được từ biển hiệu đến avatar.","basePrice":990000,"rushSurcharge":300000,"includedRevisions":3,"slaDays":3,"active":true,"deliverables":[{"label":"Logo chính (SVG, PNG)"},{"label":"Bản đen trắng"},{"label":"Biểu tượng 1:1"}],"options":[{"code":"mini","label":"Bộ nhận diện mini (danh thiếp, ly)","price":300000}],"createdAt":"2026-11-11T12:39:29.350Z","updatedAt":"2026-11-11T12:39:29.350Z"}'::jsonb),
('services','svc-post','{"code":"post","name":"Bộ 6 post mạng xã hội","shortName":"Thiết kế post","description":"Bộ post Facebook/Instagram đồng bộ nhận diện, kèm caption gợi ý.","basePrice":690000,"rushSurcharge":200000,"includedRevisions":2,"slaDays":2,"active":true,"deliverables":[{"label":"6 post 1:1 (PNG)"},{"label":"File Canva chỉnh sửa được"},{"label":"Caption gợi ý"}],"options":[{"code":"more3","label":"Thêm 3 post","price":290000}],"createdAt":"2026-11-11T12:39:30.350Z","updatedAt":"2026-11-11T12:39:29.350Z"}'::jsonb),
('services','svc-video','{"code":"video","name":"Video AI 15 giây","shortName":"Video AI","description":"Video dọc 9:16 cho TikTok/Reels, dựng bằng AI từ ảnh và ý tưởng của chị.","basePrice":990000,"rushSurcharge":300000,"includedRevisions":2,"slaDays":3,"active":true,"deliverables":[{"label":"Video MP4 9:16"},{"label":"Bản không chữ"},{"label":"Ảnh bìa"}],"options":[{"code":"sub","label":"Phụ đề tiếng Việt","price":150000},{"code":"music","label":"Nhạc nền bản quyền","price":150000}],"createdAt":"2026-11-11T12:39:31.350Z","updatedAt":"2026-11-11T12:39:29.350Z"}'::jsonb),
('services','svc-landing','{"code":"landing","name":"Landing page","shortName":"Landing page","description":"Trang đích một trang trên WordPress/Flatsome, tối ưu điện thoại.","basePrice":2900000,"rushSurcharge":800000,"includedRevisions":2,"slaDays":5,"active":true,"deliverables":[{"label":"Trang hoàn chỉnh trên tên miền của chị"},{"label":"Tài khoản quản trị"},{"label":"Hướng dẫn chỉnh nội dung"}],"options":[{"code":"form","label":"Form đặt bàn / đặt hàng","price":400000},{"code":"host","label":"Tên miền + hosting 1 năm","price":900000}],"createdAt":"2026-11-11T12:39:32.350Z","updatedAt":"2026-11-11T12:39:29.350Z"}'::jsonb),
('plans','plan-co-ban','{"code":"co-ban","name":"Cơ bản","price":1490000,"creditAmount":1600000,"parallelJobs":1,"active":true,"perks":[{"label":"1 việc chạy cùng lúc"},{"label":"Credit dùng trong 30 ngày"},{"label":"Hỗ trợ trong giờ làm việc"}],"createdAt":"2026-11-11T12:39:29.350Z","updatedAt":"2026-11-11T12:39:29.350Z"}'::jsonb),
('plans','plan-tang-truong','{"code":"tang-truong","name":"Tăng trưởng","price":2990000,"creditAmount":3400000,"parallelJobs":2,"active":true,"perks":[{"label":"2 việc chạy cùng lúc"},{"label":"Ưu tiên xếp hàng"},{"label":"Thêm 1 lượt sửa mỗi đơn"}],"createdAt":"2026-11-11T12:39:29.350Z","updatedAt":"2026-11-11T12:39:29.350Z"}'::jsonb),
('plans','plan-doanh-nghiep','{"code":"doanh-nghiep","name":"Doanh nghiệp","price":5990000,"creditAmount":7000000,"parallelJobs":4,"active":true,"perks":[{"label":"4 việc chạy cùng lúc"},{"label":"Bộ nhận diện lưu sẵn"},{"label":"Chuyên viên riêng"}],"createdAt":"2026-11-11T12:39:29.350Z","updatedAt":"2026-11-11T12:39:29.350Z"}'::jsonb)
on conflict do nothing;