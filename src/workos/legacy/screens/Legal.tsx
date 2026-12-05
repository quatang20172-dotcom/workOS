import { Icon } from '../ui'

const PAGES = {
  terms: {
    title: 'Điều khoản dịch vụ',
    intro: 'Bản tóm tắt cách AI Studio làm việc với khách hàng. Phạm vi, giá, số lượt sửa và thời gian giao của từng việc được ghi trong báo giá bạn chấp nhận.',
    sections: [
      ['Đặt việc và báo giá', 'Báo giá dựa trên bảng giá công khai và yêu cầu bạn gửi. Giá được giữ theo báo giá đã chấp nhận; nếu bạn đổi phạm vi hoặc cần thêm lượt sửa, Studio gửi báo giá bổ sung để bạn quyết định.'],
      ['Thanh toán', 'Bạn đặt cọc qua VietQR hoặc credit gói tháng. Phần còn lại thanh toán sau khi duyệt bản cuối, trước khi nhận tệp gốc.'],
      ['Lượt sửa và thời gian giao', 'Mỗi dịch vụ có số lượt sửa và thời gian giao mục tiêu, tính từ khi đủ yêu cầu và đã đặt cọc.'],
      ['Quyền sử dụng', 'Sau khi thanh toán đủ, bạn được sử dụng sản phẩm theo điều khoản của dự án ghi trong báo giá.'],
      ['Liên hệ', 'Nếu có câu hỏi về điều khoản, hãy nhắn Studio qua kênh bạn đang trao đổi trước khi đặt cọc.'],
    ],
  },
  privacy: {
    title: 'Chính sách quyền riêng tư',
    intro: 'Bản tóm tắt cách AI Studio dùng thông tin bạn cung cấp khi tạo tài khoản và đặt việc.',
    sections: [
      ['Thông tin chúng tôi lưu', 'Tên, email, tên doanh nghiệp (nếu có), yêu cầu công việc, tệp bạn tải lên và góp ý trên bản nháp.'],
      ['Mục đích sử dụng', 'Để thực hiện việc bạn đặt, gửi báo giá, thông báo tiến độ và hỗ trợ bạn. Chúng tôi không bán thông tin của bạn.'],
      ['Ai được xem', 'Chỉ đội ngũ Studio và chuyên viên được giao việc của bạn mới xem được tệp và yêu cầu liên quan.'],
      ['Yêu cầu của bạn', 'Bạn có thể nhắn Studio để xem, sửa hoặc xóa thông tin tài khoản của mình.'],
    ],
  },
} as const

export default function Legal({ kind }: { kind: keyof typeof PAGES }) {
  const page = PAGES[kind]
  return (
    <main className="min-h-dvh bg-studio-paper text-studio-dark">
      <div className="mx-auto grid max-w-2xl gap-8 px-6 py-12 max-sm:px-4">
        <a href="#/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"><span className="grid size-8 place-items-center rounded-full bg-studio-dark text-studio-lime"><Icon name="spark" size={15} /></span>AI Studio</a>
        <header className="grid gap-3">
          <h1 className="text-4xl tracking-[-0.03em]">{page.title}</h1>
          <p className="text-[15px] leading-relaxed text-studio-dark/70">{page.intro}</p>
        </header>
        <ol className="grid gap-6">
          {(page.sections as ReadonlyArray<readonly [string, string]>).map(([title, body], index) => (
            <li key={title} className="grid gap-1.5 border-t border-studio-dark/15 pt-5">
              <h2 className="text-lg font-medium">{index + 1}. {title}</h2>
              <p className="text-sm leading-relaxed text-studio-dark/75">{body}</p>
            </li>
          ))}
        </ol>
        <nav className="flex flex-wrap gap-4 text-sm" aria-label="Liên kết">
          <a href="#/dang-nhap" className="inline-flex min-h-11 items-center gap-1 font-medium text-studio-purple">Về trang đăng nhập<Icon name="arrow" size={14} /></a>
          <a href={kind === 'terms' ? '#/quyen-rieng-tu' : '#/dieu-khoan'} className="inline-flex min-h-11 items-center text-studio-dark/70 hover:text-studio-dark">{kind === 'terms' ? PAGES.privacy.title : PAGES.terms.title}</a>
        </nav>
      </div>
    </main>
  )
}
