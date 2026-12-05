import { useEffect, useState } from 'react'
import { activeServices, useStore } from '../store'
import { navigate } from '../router'
import { Btn, Icon, vnd } from '../ui'
import { smePackage } from '@/workos/lib/sme-packages'
import { getResourceStorefront } from '@/workos/actions/resources'

type Language = 'vi' | 'en'

const COPY = {
  vi: {
    nav: ['Dịch vụ', 'Cách làm', 'Hỏi đáp'],
    resources: 'Kho tài nguyên',
    login: 'Đăng nhập',
    enter: 'Vào ứng dụng',
    start: 'Bắt đầu một dự án',
    eyebrow: 'AI STUDIO · SÁNG TẠO CÓ NGƯỜI DUYỆT',
    hero: ['Ý tưởng lớn.', 'Làm gọn bằng AI.', 'Duyệt kỹ bởi người.'],
    intro:
      'Một studio sáng tạo dành cho doanh nghiệp nhỏ — từ logo, social, video đến landing page. Brief trong 3 phút, theo dõi từng bước, góp ý ngay trên bản nháp.',
    seeWork: 'Khám phá cách làm',
    proof: 'AI chạy nhanh. Chuyên viên giữ chuẩn.',
    live: 'ĐANG THỰC HIỆN',
    draft: 'Bộ nhận diện Mộc An · Bản 02',
    checked: 'Đã kiểm tra 5/5 tiêu chí',
    strip: ['Logo & nhận diện', 'Social content', 'Video AI', 'Landing page', 'Visual review'],
    servicesKicker: 'DỊCH VỤ 01—04',
    servicesTitle: 'Đủ nhanh để bắt nhịp. Đủ kỹ để dùng thật.',
    servicesSub: 'Giá rõ từ đầu, có lượt sửa và thời gian giao cụ thể. Không báo giá mơ hồ.',
    from: 'Từ',
    days: 'ngày',
    revisions: 'lượt sửa',
    book: 'Đặt việc này',
    reviewKicker: 'REVIEW TRỰC QUAN',
    reviewTitle: 'Đừng diễn tả “chỗ bên trái”. Ghim thẳng vào đó.',
    reviewBody:
      'Khoanh vùng, ghim comment, gửi voice hoặc capture màn hình. Mọi phản hồi nằm đúng trên phiên bản cần sửa — cả bạn và chuyên viên đều không bỏ sót.',
    reviewPoints: [
      'Ghim comment theo tọa độ',
      'So sánh phiên bản rõ ràng',
      'Mọi quyết định có lịch sử',
    ],
    pin: 'Logo nhỏ hơn 10% nhé',
    resolved: 'ĐÃ XỬ LÝ',
    processKicker: 'QUY TRÌNH',
    processTitle: 'Từ một tin nhắn đến tệp hoàn chỉnh.',
    steps: [
      [
        '01',
        'Kể điều bạn cần',
        'Chat với trợ lý AI, tải file tham khảo và chốt brief trong vài phút.',
      ],
      [
        '02',
        'Duyệt giá & đặt cọc',
        'Báo giá lấy từ bảng giá công khai. Thanh toán nhanh qua VietQR.',
      ],
      [
        '03',
        'Theo dõi trực tiếp',
        'Xem từng bước, nhận bản nháp và góp ý ngay trong Visual Review.',
      ],
      [
        '04',
        'Nhận bản đã duyệt',
        'AI kiểm tra checklist, chuyên viên duyệt lần cuối rồi mới giao tệp gốc.',
      ],
    ],
    agentKicker: 'AI AGENT CHO BÁN HÀNG',
    agentTitle: 'Không chỉ tạo nội dung. Studio còn giúp bạn bán hàng.',
    agentBody:
      'Agent học đúng sản phẩm, giá và chính sách của shop; trả lời đa kênh 24/7 và chuyển khách quan tâm cho nhân viên — luôn xin phép trước khi lưu thông tin.',
    agentCta: 'Tìm hiểu agent bán hàng',
    customer: 'Khách hàng',
    customerMessage: 'Bên mình nhận đơn 30 ly cho thứ sáu không?',
    agentMessage:
      'Dạ có. Đơn từ 20 ly được giảm 10%. Em có thể chuyển nhân viên Hân tư vấn chi tiết nhé?',
    hotLead: 'KHÁCH QUAN TÂM · ĐÃ CHUYỂN NHÂN VIÊN',
    faqKicker: 'HỎI ĐÁP',
    faqTitle: 'Rõ trước khi bắt đầu.',
    faqs: [
      [
        'AI làm hết hay có người kiểm tra?',
        'AI thực hiện và tự kiểm tra theo checklist. Một chuyên viên phù hợp với từng loại việc sẽ duyệt bản cuối trước khi gửi đến bạn.',
      ],
      [
        'Giá có thay đổi giữa chừng không?',
        'Không. Giá được chốt theo báo giá bạn chấp nhận. Chỉ khi bạn chủ động đổi phạm vi hoặc mua thêm lượt sửa mới có báo giá phụ.',
      ],
      [
        'Tôi thanh toán thế nào?',
        'Bạn đặt cọc bằng VietQR hoặc credit gói tháng. Phần còn lại được thanh toán sau khi duyệt bản cuối, trước khi mở tệp gốc.',
      ],
      [
        'Tôi có toàn quyền sử dụng sản phẩm?',
        'Có. Sau khi thanh toán đủ, bạn được sử dụng thương mại không giới hạn theo điều khoản của dự án.',
      ],
    ],
    finalKicker: 'CÓ MỘT Ý TƯỞNG?',
    finalTitle: 'Hãy biến nó thành thứ có thể dùng được.',
    finalBody: 'Trợ lý AI trả lời ngay. Chuyên viên hỗ trợ mỗi ngày từ 8:00–21:00.',
    finalCta: 'Chat với trợ lý AI',
    footerLine: 'Studio sáng tạo AI cho doanh nghiệp nhỏ.',
    legal: ['Quyền riêng tư', 'Điều khoản', 'AI & bản quyền'],
  },
  en: {
    nav: ['Services', 'How it works', 'FAQ'],
    resources: 'Resources',
    login: 'Log in',
    enter: 'Open workspace',
    start: 'Start a project',
    eyebrow: 'AI STUDIO · HUMAN-REVIEWED CREATIVE',
    hero: ['Big ideas.', 'Built fast with AI.', 'Finished by people.'],
    intro:
      'A creative studio for small businesses — from brand identity and social to video and landing pages. Brief in 3 minutes, follow every step, and review directly on the work.',
    seeWork: 'See how it works',
    proof: 'AI brings the speed. People hold the standard.',
    live: 'IN PROGRESS',
    draft: 'Mộc An identity · Draft 02',
    checked: 'Passed 5/5 quality checks',
    strip: ['Brand identity', 'Social content', 'AI video', 'Landing pages', 'Visual review'],
    servicesKicker: 'SERVICES 01—04',
    servicesTitle: 'Fast enough to keep pace. Refined enough to use.',
    servicesSub: 'Clear pricing, revision rounds, and delivery dates. No vague estimates.',
    from: 'From',
    days: 'days',
    revisions: 'revisions',
    book: 'Start this project',
    reviewKicker: 'VISUAL REVIEW',
    reviewTitle: 'Don’t describe “the bit on the left.” Pin it.',
    reviewBody:
      'Mark an area, pin a comment, send a voice note, or capture your screen. Feedback stays on the exact version it belongs to — nothing gets lost.',
    reviewPoints: [
      'Coordinate-based comments',
      'Clear version comparison',
      'A complete decision history',
    ],
    pin: 'Make the logo 10% smaller',
    resolved: 'RESOLVED',
    processKicker: 'PROCESS',
    processTitle: 'From one message to finished files.',
    steps: [
      [
        '01',
        'Tell us what you need',
        'Chat with the AI assistant, upload references, and shape a clear brief in minutes.',
      ],
      [
        '02',
        'Approve & deposit',
        'Your quote comes from public pricing. Pay the deposit instantly with VietQR.',
      ],
      [
        '03',
        'Follow the work',
        'See each step, receive drafts, and leave precise feedback in Visual Review.',
      ],
      [
        '04',
        'Receive reviewed files',
        'AI checks every requirement and a specialist completes the final review.',
      ],
    ],
    agentKicker: 'AI AGENT FOR SALES',
    agentTitle: 'Beyond content. Your studio can help you sell.',
    agentBody:
      'Your agent learns your real products, prices, and policies; answers across channels 24/7 and hands hot leads to your team — always asking permission before saving details.',
    agentCta: 'Explore the sales agent',
    customer: 'Customer',
    customerMessage: 'Can you do an order of 30 drinks for Friday?',
    agentMessage: 'Yes. Orders over 20 get 10% off. May I connect you with Hân for the details?',
    hotLead: 'HOT LEAD · HANDED TO YOUR TEAM',
    faqKicker: 'FAQ',
    faqTitle: 'Know before you begin.',
    faqs: [
      [
        'Is everything made by AI?',
        'AI executes and runs a quality checklist. A specialist for each craft reviews the final work before you receive it.',
      ],
      [
        'Can the price change midway?',
        'No. Your accepted quote is fixed. A supplementary quote only appears if you change the scope or request extra revisions.',
      ],
      [
        'How do payments work?',
        'Pay the deposit through VietQR or monthly credits. The balance is due after final approval and before source files unlock.',
      ],
      [
        'Do I own the finished work?',
        'Yes. Once fully paid, you receive unlimited commercial usage under the project terms.',
      ],
    ],
    finalKicker: 'HAVE AN IDEA?',
    finalTitle: 'Let’s make it something you can use.',
    finalBody: 'The AI assistant replies instantly. Specialists are online daily from 8:00–21:00.',
    finalCta: 'Chat with the AI assistant',
    footerLine: 'An AI creative studio for small businesses.',
    legal: ['Privacy', 'Terms', 'AI & copyright'],
  },
} as const

const SERVICE_EN: Record<string, { name: string; desc: string }> = {
  logo: {
    name: 'Minimal brand identity',
    desc: 'A versatile vector logo system, monochrome version, and social-ready mark.',
  },
  post: {
    name: '6-piece social set',
    desc: 'A cohesive Facebook and Instagram set with editable files and caption ideas.',
  },
  video: {
    name: '15-second AI video',
    desc: 'A vertical TikTok or Reels video crafted from your images and creative direction.',
  },
  landing: {
    name: 'Landing page',
    desc: 'A focused, mobile-first page ready to convert visitors into customers.',
  },
}

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1616698934831-0f0dfddb512e?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1400'
const REVIEW_IMAGE =
  'https://images.unsplash.com/photo-1724645429135-151152545a89?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1200'

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
}

export default function Landing() {
  const [language, setLanguage] = useState<Language>('vi')
  const { db } = useStore()
  const [hasResources, setHasResources] = useState(false)
  useEffect(() => {
    let active = true
    void getResourceStorefront().then(items => { if (active) setHasResources(items.length > 0) }).catch(() => undefined)
    return () => { active = false }
  }, [])
  const catalog = activeServices(db)
  const services = catalog.filter(service => !smePackage(service.code))
  const packages = catalog.filter(service => smePackage(service.code))
  const t = COPY[language]
  const start = db.session.client.loggedIn ? '/app/dat-viec' : '/dang-nhap/dat-viec'

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  return (
    <div className="landing min-h-dvh overflow-hidden bg-studio-dark text-studio-paper">
      <header className="relative z-40 mx-auto flex h-20 max-w-[1440px] items-center gap-7 px-8 max-md:h-16 max-md:px-4">
        <a href="#/" className="flex items-center gap-3 font-semibold tracking-[-0.03em]">
          <span className="grid size-8 place-items-center rounded-full bg-studio-lime text-studio-dark">
            <Icon name="spark" size={17} />
          </span>
          <span>AI Studio</span>
        </a>
        <nav className="ml-8 flex gap-7 text-xs text-studio-muted max-lg:hidden">
          {[
            ['dich-vu', t.nav[0]],
            ['quy-trinh', t.nav[1]],
            ['duyet-boi-nguoi', language === 'vi' ? 'Duyệt bởi người' : 'Human review'],
          ].map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={(event) => {
                event.preventDefault()
                scrollTo(id)
              }}
              className="transition-colors hover:text-studio-paper"
            >
              {label}
            </a>
          ))}
          {hasResources && <a href="#/tai-nguyen" className="transition-colors hover:text-studio-paper">{t.resources}</a>}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div
            className="flex rounded-full border border-white/15 p-0.5 text-[11px]"
            aria-label="Language"
          >
            {(['vi', 'en'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setLanguage(item)}
                aria-pressed={language === item}
                className={`min-h-8 rounded-full px-2.5 uppercase transition-colors ${language === item ? 'bg-studio-paper text-studio-dark' : 'text-studio-muted hover:text-white'}`}
              >
                {item}
              </button>
            ))}
          </div>
          <Btn
            kind="plain"
            onClick={() => navigate(db.session.client.loggedIn ? '/app' : '/dang-nhap')}
            className="text-studio-paper hover:bg-white/10 max-sm:hidden"
          >
            {db.session.client.loggedIn ? t.enter : t.login}
          </Btn>
          <Btn
            kind="plain"
            onClick={() => navigate(start)}
            aria-label={language === 'vi' ? 'Đặt việc' : 'Start a project'}
            className="rounded-full border-studio-lime bg-studio-lime text-studio-dark hover:bg-white max-md:px-3"
          >
            <span className="max-sm:hidden">{language === 'vi' ? 'Đặt việc' : 'Start a project'}</span>
            <Icon name="arrow" size={15} />
          </Btn>
        </div>
      </header>

      <main>
        <section className="relative mx-auto grid min-h-[calc(100dvh-80px)] max-w-[1440px] grid-cols-[1.25fr_.75fr] items-end gap-8 px-8 pb-10 pt-14 max-lg:grid-cols-1 max-md:min-h-0 max-md:px-4 max-md:pb-6 max-md:pt-10">
          <div className="pointer-events-none absolute -left-36 top-8 size-[520px] rounded-full bg-studio-purple/20 blur-[140px]" />
          <div className="relative z-10 pb-10 max-lg:pb-0">
            <h1 className="max-w-[970px] text-[clamp(3.5rem,7.4vw,8.5rem)] font-medium leading-[.86] tracking-[-0.07em]">
              {t.hero.map((line, index) => (
                <span
                  key={line}
                  className={`landing-reveal block ${index === 1 ? 'text-studio-lime' : ''}`}
                  style={{ animationDelay: `${100 + index * 90}ms` }}
                >
                  {line}
                </span>
              ))}
            </h1>
            <div
              className="landing-reveal mt-10 flex max-w-3xl items-end gap-10 max-md:mt-8 max-md:flex-col max-md:items-start max-md:gap-6"
              style={{ animationDelay: '420ms' }}
            >
              <p className="max-w-xl text-base leading-relaxed text-studio-muted max-md:text-sm">
                {t.intro}
              </p>
              <button
                type="button"
                onClick={() => scrollTo('quy-trinh')}
                className="group flex shrink-0 items-center gap-3 text-sm font-medium"
              >
                <span className="grid size-11 place-items-center rounded-full border border-white/25 transition-colors group-hover:border-studio-lime group-hover:bg-studio-lime group-hover:text-studio-dark">
                  <Icon name="down" />
                </span>
                {t.seeWork}
              </button>
            </div>
          </div>

          <figure
            className="landing-reveal relative min-h-[560px] overflow-hidden rounded-[28px] bg-studio-purple max-lg:min-h-[500px] max-md:min-h-[420px]"
            style={{ animationDelay: '260ms' }}
          >
            <img
              src={HERO_IMAGE}
              alt={
                language === 'vi'
                  ? 'Chân dung sáng tạo trong studio'
                  : 'Creative portrait in a studio'
              }
              className="absolute inset-0 size-full object-cover grayscale-[15%]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-studio-dark/80 via-transparent to-transparent" />
            <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full bg-studio-dark/80 px-3 py-2 font-mono text-[10px] tracking-[0.12em] backdrop-blur-md">
              <i className="live size-1.5 rounded-full bg-studio-lime" /> {language === 'vi' ? 'HÌNH MINH HỌA' : 'ILLUSTRATION'}
            </div>
            <figcaption className="absolute inset-x-5 bottom-5 rounded-2xl border border-white/15 bg-studio-dark/85 p-5 backdrop-blur-xl">
              <div className="mb-4 flex items-start gap-3">
                <span className="grid size-9 place-items-center rounded-full bg-studio-lime text-studio-dark">
                  <Icon name="spark" size={16} />
                </span>
                <div>
                  <b className="block text-sm">{t.draft}</b>
                  <span className="text-xs text-studio-muted">{t.checked}</span>
                </div>
                <span className="ml-auto font-mono text-xs text-studio-lime">72%</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-white/10">
                <i className="landing-progress block h-full rounded-full bg-studio-lime" />
              </div>
            </figcaption>
          </figure>
        </section>

        <section
          id="quy-trinh"
          className="mx-auto max-w-[1440px] px-8 py-28 max-md:px-4 max-md:py-20"
        >
          <p className="mb-6 font-mono text-[11px] tracking-[0.16em] text-studio-lime">
            {t.processKicker}
          </p>
          <h2 className="max-w-4xl text-[clamp(3rem,5.4vw,6rem)] leading-[.92] tracking-[-0.055em]">
            {t.processTitle}
          </h2>
          <ol className="mt-20 grid grid-cols-4 max-lg:grid-cols-2 max-sm:grid-cols-1">
            {(t.steps as ReadonlyArray<readonly [string, string, string]>).map(([number, title, body]) => (
              <li
                key={number}
                className="group min-h-72 border-l border-white/15 px-6 py-2 first:border-studio-lime max-sm:min-h-56"
              >
                <span className="font-mono text-xs text-studio-lime">{number}</span>
                <h3 className="mt-16 text-xl tracking-[-0.03em] max-sm:mt-10">{title}</h3>
                <p className="mt-4 text-sm leading-relaxed text-studio-muted">{body}</p>
              </li>
            ))}
          </ol>
        </section>

        {packages.length > 0 && <section aria-labelledby="landing-packages" className="mx-auto max-w-[1440px] px-8 py-20 max-md:px-4">
          <h2 id="landing-packages" className="text-3xl">Gói trọn gói</h2>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">{packages.map(service => {
            const pack = smePackage(service.code)!
            return <li key={service.code} className="grid content-start gap-4 rounded-2xl border border-white/15 p-6">
              <h3 className="text-xl">{service.name ?? pack.name}</h3>
              <p className="text-sm text-studio-muted">{service.desc || pack.description}</p>
              <p>{vnd(service.basePrice)} · {service.includedRevisions} vòng sửa</p>
              <p className="text-sm text-studio-muted">Mục tiêu {service.slaDays ?? pack.slaDays} ngày từ khi đủ yêu cầu và cọc.</p>
              <Btn kind="plain" className="text-studio-lime hover:bg-white/10" onClick={() => navigate(start)}>Đặt việc<Icon name="arrow" /></Btn>
            </li>
          })}</ul>
        </section>}

        <section id="duyet-boi-nguoi" className="bg-studio-lime text-studio-dark">
          <div className="mx-auto grid max-w-[1440px] grid-cols-2 items-center gap-16 px-8 py-28 max-lg:grid-cols-1 max-md:px-4 max-md:py-20">
            <div>
              <p className="mb-6 font-mono text-[11px] tracking-[0.16em]">{t.reviewKicker}</p>
              <h2 className="max-w-2xl text-[clamp(3rem,5.4vw,6rem)] leading-[.9] tracking-[-0.06em]">
                {language === 'vi' ? 'Duyệt bởi người trước khi giao.' : 'Reviewed by people before delivery.'}
              </h2>
              <p className="mt-8 max-w-xl text-base leading-relaxed text-studio-dark/70">
                {language === 'vi' ? 'Chuyên viên kiểm tra bản nháp trước khi gửi bạn. Bạn góp ý ngay trên phiên bản cần sửa và duyệt bản cuối trước khi nhận tệp gốc.' : 'A specialist checks the draft before sharing it. Leave feedback on the right version and approve the final work before receiving source files.'}
              </p>
              <ul className="mt-9 grid gap-3 text-sm">
                {t.reviewPoints.map((point) => (
                  <li
                    key={point}
                    className="flex items-center gap-3 border-t border-studio-dark/20 pt-3"
                  >
                    <Icon name="check" size={16} />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-studio-dark shadow-[0_30px_80px_rgb(0_0_0/.22)]">
              <img
                src={REVIEW_IMAGE}
                alt={
                  language === 'vi' ? 'Bản thiết kế đang được góp ý' : 'Creative work under review'
                }
                className="size-full object-cover opacity-90"
              />
              <span className="absolute left-[42%] top-[34%] grid size-9 place-items-center rounded-full border-4 border-white bg-studio-purple text-xs font-semibold text-white shadow-xl">
                1
              </span>
              <div className="absolute left-[30%] top-[46%] w-56 rounded-2xl bg-white p-4 text-studio-dark shadow-2xl max-sm:left-4">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <span className="grid size-6 place-items-center rounded-full bg-studio-purple text-[9px] text-white">
                    AN
                  </span>
                  Anh<span className="ml-auto text-[10px] text-studio-dark/45">10:42</span>
                </div>
                <p className="mt-3 text-sm">{t.pin}</p>
                <span className="mt-3 inline-flex rounded-full bg-studio-lime px-2 py-1 font-mono text-[9px]">
                  {t.resolved}
                </span>
              </div>
              <div className="absolute inset-x-5 bottom-5 flex items-center gap-3 rounded-xl bg-studio-dark/90 px-4 py-3 text-white backdrop-blur">
                <Icon name="eye" size={16} />
                <span className="text-xs">v1</span>
                <div className="h-px flex-1 bg-white/15" />
                <b className="text-xs">v2 · 3/3</b>
              </div>
            </div>
          </div>
        </section>

        <section
          id="dich-vu"
          className="mx-auto max-w-[1440px] px-8 py-28 max-md:px-4 max-md:py-20"
        >
          <div className="mb-16 grid grid-cols-[.7fr_1.3fr] gap-10 max-md:grid-cols-1 max-md:gap-5">
            <p className="font-mono text-[11px] tracking-[0.16em] text-studio-lime">
              {t.servicesKicker}
            </p>
            <div>
              <h2 className="max-w-4xl text-[clamp(2.5rem,5vw,5rem)] leading-[.95] tracking-[-0.055em]">
                {language === 'vi' ? 'Bảng giá dịch vụ' : 'Service pricing'}
              </h2>
              <p className="mt-6 max-w-xl text-sm leading-relaxed text-studio-muted">
                {t.servicesSub}
              </p>
            </div>
          </div>
          <ul className="grid grid-cols-4 border-y border-white/15 max-lg:grid-cols-2 max-sm:grid-cols-1">
            {services.map((service, index) => {
              const translated = language === 'en' ? SERVICE_EN[service.code] : null
              return (
                <li
                  key={service.code}
                  className="group relative flex min-h-[390px] flex-col border-r border-white/15 p-6 last:border-r-0 max-lg:border-b max-sm:border-r-0"
                >
                  <div className="flex items-center justify-between font-mono text-[10px] text-studio-muted">
                    <span>0{index + 1}</span>
                    <span>
                      {service.slaDays} {t.days}
                    </span>
                  </div>
                  <span className="my-8 grid size-12 place-items-center rounded-full border border-white/15 text-studio-lime transition-all duration-300 group-hover:rotate-12 group-hover:border-studio-lime group-hover:bg-studio-lime group-hover:text-studio-dark">
                    <Icon
                      name={['spark', 'grid', 'pulse', 'desktop'][index] ?? 'spark'}
                      size={20}
                    />
                  </span>
                  <h3 className="text-2xl leading-tight tracking-[-0.035em]">
                    {translated?.name ?? service.name}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-studio-muted">
                    {translated?.desc ?? service.desc}
                  </p>
                  <div className="mt-auto pt-8">
                    <p className="mb-4 text-xs text-studio-muted">
                      {t.from}{' '}
                      <b className="ml-1 text-base text-studio-paper">{vnd(service.basePrice)}</b> ·{' '}
                      {service.includedRevisions} {t.revisions}
                    </p>
                    <button
                      type="button"
                      onClick={() => navigate(start)}
                      className="flex items-center gap-2 text-sm font-medium text-studio-lime hover:underline"
                    >
                      {t.book}
                      <Icon name="arrow" size={14} />
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>

        <section className="mx-4 mb-4 rounded-[32px] bg-studio-paper px-8 py-24 text-center text-studio-dark max-md:px-4 max-md:py-16">
          <p className="mb-6 font-mono text-[11px] tracking-[0.16em] text-studio-purple">
            {t.finalKicker}
          </p>
          <h2 className="mx-auto max-w-5xl text-[clamp(3rem,6.5vw,7rem)] leading-[.88] tracking-[-0.065em]">
            {t.finalTitle}
          </h2>
          <p className="mx-auto mt-7 max-w-lg text-sm text-studio-dark/60">{t.finalBody}</p>
          {/* Plain button: Btn's ghost kind forces bg-white, which hid the white label (B12 screenshot bug). */}
          <button
            type="button"
            onClick={() => navigate(start)}
            className="mt-9 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-studio-dark bg-studio-dark px-6 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-studio-purple"
          >
            {language === 'vi' ? 'Đặt việc' : 'Start a project'}
            <Icon name="arrow" size={15} />
          </button>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-6 px-8 py-10 text-xs text-studio-muted max-md:px-4">
        <a href="#/" className="flex items-center gap-2 font-medium text-studio-paper">
          <span className="grid size-7 place-items-center rounded-full bg-studio-lime text-studio-dark">
            <Icon name="spark" size={13} />
          </span>
          AI Studio
        </a>
        <span>{t.footerLine}</span>
        <div className="ml-auto flex flex-wrap gap-5">
          {t.legal.map((item) => (
            <a key={item} href="#/" className="hover:text-studio-paper">
              {item}
            </a>
          ))}
          <a href="#/admin" className="hover:text-studio-paper">
            Cổng Studio
          </a>
        </div>
      </footer>
    </div>
  )
}
