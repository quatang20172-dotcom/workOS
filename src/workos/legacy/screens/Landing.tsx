import { useEffect, useState } from 'react'
import { activeServices, useStore } from '../store'
import { navigate } from '../router'
import { Btn, Icon, vnd } from '../ui'
import { smePackage } from '@/workos/lib/sme-packages'
import { getResourceStorefront } from '@/workos/actions/resources'

type Language = 'vi' | 'en'
type PriceTab = 'packages' | 'services'

const COPY = {
  vi: {
    nav: ['Mẫu sản phẩm', 'Cách làm', 'Bảng giá', 'Hỏi đáp'],
    resources: 'Kho tài nguyên',
    login: 'Đăng nhập',
    enter: 'Vào ứng dụng',
    order: 'Đặt việc',
    orderNow: 'Đặt việc ngay',
    seePricing: 'Xem bảng giá',
    eyebrow: 'STUDIO SÁNG TẠO CHO DOANH NGHIỆP NHỎ',
    hero: ['Ý tưởng lớn.', 'Làm gọn bằng AI.', 'Duyệt kỹ bởi người.'],
    intro:
      'Logo, bài social, video ngắn và landing page với giá rõ từ đầu. AI làm nhanh, chuyên viên kiểm tra trước khi giao — bạn góp ý ngay trên bản nháp.',
    trust: ['Thanh toán VietQR', 'Chuyên viên duyệt trước khi giao', 'Sửa theo lượt rõ ràng'],
    illustration: 'HÌNH MINH HỌA',
    draft: 'Bộ nhận diện Mộc An · Bản 02',
    checked: 'Đã kiểm tra 5/5 tiêu chí',
    samplesKicker: 'MẪU SẢN PHẨM',
    samplesTitle: 'Bạn sẽ nhận được gì.',
    samplesNote: 'Hình minh họa phong cách sản phẩm theo từng dịch vụ — không phải dự án của khách hàng.',
    sampleLabel: 'MẪU MINH HỌA',
    samples: [
      ['Logo & nhận diện', 'Logo, bảng màu, danh thiếp'],
      ['Bộ bài social', '6 bài đồng bộ cho Facebook, Instagram'],
      ['Video ngắn AI', 'Video dọc 15 giây cho TikTok, Reels'],
      ['Landing page', 'Trang bán hàng tối ưu cho điện thoại'],
    ],
    reviewKicker: 'REVIEW TRỰC QUAN',
    reviewTitle: 'Duyệt bởi người trước khi giao.',
    reviewBody:
      'Chuyên viên kiểm tra bản nháp trước khi gửi bạn. Bạn góp ý ngay trên phiên bản cần sửa và duyệt bản cuối trước khi nhận tệp gốc.',
    reviewPoints: ['Ghim comment theo tọa độ', 'So sánh phiên bản rõ ràng', 'Mọi quyết định có lịch sử'],
    pin: 'Logo nhỏ hơn 10% nhé',
    resolved: 'ĐÃ XỬ LÝ',
    processKicker: 'CÁCH LÀM',
    processTitle: 'Từ một tin nhắn đến tệp hoàn chỉnh.',
    steps: [
      ['01', 'Kể điều bạn cần', 'Chọn dịch vụ, tải file tham khảo và chốt yêu cầu trong vài phút.'],
      ['02', 'Duyệt giá & đặt cọc', 'Báo giá lấy từ bảng giá công khai. Thanh toán nhanh qua VietQR.'],
      ['03', 'Theo dõi trực tiếp', 'Xem từng bước, nhận bản nháp và góp ý ngay trên bản nháp.'],
      ['04', 'Nhận bản đã duyệt', 'AI kiểm tra checklist, chuyên viên duyệt lần cuối rồi mới giao tệp gốc.'],
    ],
    pricingKicker: 'BẢNG GIÁ',
    pricingTitle: 'Giá rõ từ đầu.',
    pricingSub: 'Có lượt sửa và thời gian giao cụ thể. Không báo giá mơ hồ.',
    tabs: { packages: 'Gói trọn gói', services: 'Dịch vụ lẻ' },
    from: 'Từ',
    days: 'ngày',
    revisions: 'lượt sửa',
    slaNote: (days: number) => `Giao mục tiêu ${days} ngày từ khi đủ yêu cầu và cọc.`,
    book: 'Đặt việc này',
    swipe: 'Vuốt ngang để xem thêm',
    faqKicker: 'HỎI ĐÁP',
    faqTitle: 'Rõ trước khi bắt đầu.',
    faqs: [
      ['AI làm hết hay có người kiểm tra?', 'AI thực hiện và tự kiểm tra theo checklist. Một chuyên viên phù hợp với từng loại việc sẽ duyệt bản cuối trước khi gửi đến bạn.'],
      ['Bao lâu thì tôi nhận được sản phẩm?', 'Mỗi gói và dịch vụ ghi rõ số ngày giao mục tiêu trên bảng giá, tính từ khi đủ yêu cầu và đã đặt cọc. Bạn theo dõi tiến độ trực tiếp trong ứng dụng.'],
      ['Tôi được sửa bao nhiêu lần?', 'Số lượt sửa đi kèm được ghi trên bảng giá và báo giá. Nếu cần thêm, bạn có thể mua thêm lượt sửa theo báo giá bổ sung.'],
      ['Giá có thay đổi giữa chừng không?', 'Không. Giá được chốt theo báo giá bạn chấp nhận. Chỉ khi bạn chủ động đổi phạm vi hoặc mua thêm lượt sửa mới có báo giá phụ.'],
      ['Tôi thanh toán thế nào?', 'Bạn đặt cọc bằng VietQR hoặc credit gói tháng. Phần còn lại được thanh toán sau khi duyệt bản cuối, trước khi mở tệp gốc.'],
      ['Tôi có toàn quyền sử dụng sản phẩm?', 'Có. Sau khi thanh toán đủ, bạn được sử dụng thương mại không giới hạn theo điều khoản của dự án.'],
      ['Nếu tôi không hài lòng thì sao?', 'Hãy góp ý trên bản nháp trong các lượt sửa đi kèm. Nếu cần dừng việc hoặc hỏi về hoàn tiền, Studio sẽ trao đổi trực tiếp với bạn dựa trên tiến độ thực tế và điều khoản trong báo giá.'],
    ],
    finalKicker: 'CÓ MỘT Ý TƯỞNG?',
    finalTitle: 'Hãy biến nó thành thứ có thể dùng được.',
    finalBody: 'Tạo tài khoản miễn phí, chọn dịch vụ và nhận báo giá ngay. Bạn chỉ thanh toán khi đồng ý.',
    stickyNote: 'Giá rõ · VietQR · Có người duyệt',
    footerLine: 'Studio sáng tạo AI cho doanh nghiệp nhỏ.',
    legal: [['Quyền riêng tư', '#/bao-mat'], ['Điều khoản', '#/dieu-khoan']],
  },
  en: {
    nav: ['Samples', 'How it works', 'Pricing', 'FAQ'],
    resources: 'Resources',
    login: 'Log in',
    enter: 'Open workspace',
    order: 'Start a project',
    orderNow: 'Start a project',
    seePricing: 'See pricing',
    eyebrow: 'A CREATIVE STUDIO FOR SMALL BUSINESSES',
    hero: ['Big ideas.', 'Built fast with AI.', 'Finished by people.'],
    intro:
      'Logos, social posts, short videos and landing pages with clear pricing upfront. AI brings the speed, a specialist checks everything before delivery — and you comment right on the draft.',
    trust: ['VietQR payments', 'Specialist-reviewed delivery', 'Clear revision rounds'],
    illustration: 'ILLUSTRATION',
    draft: 'Mộc An identity · Draft 02',
    checked: 'Passed 5/5 quality checks',
    samplesKicker: 'SAMPLE WORK',
    samplesTitle: 'What you get.',
    samplesNote: 'Illustrations of each service’s style — not client projects.',
    sampleLabel: 'SAMPLE',
    samples: [
      ['Brand identity', 'Logo, palette, business card'],
      ['Social set', '6 cohesive Facebook & Instagram posts'],
      ['Short AI video', '15-second vertical video for TikTok, Reels'],
      ['Landing page', 'A mobile-first sales page'],
    ],
    reviewKicker: 'VISUAL REVIEW',
    reviewTitle: 'Reviewed by people before delivery.',
    reviewBody:
      'A specialist checks the draft before sharing it. Leave feedback on the right version and approve the final work before receiving source files.',
    reviewPoints: ['Coordinate-based comments', 'Clear version comparison', 'A complete decision history'],
    pin: 'Make the logo 10% smaller',
    resolved: 'RESOLVED',
    processKicker: 'HOW IT WORKS',
    processTitle: 'From one message to finished files.',
    steps: [
      ['01', 'Tell us what you need', 'Pick a service, upload references and shape a clear brief in minutes.'],
      ['02', 'Approve & deposit', 'Your quote comes from public pricing. Pay the deposit instantly with VietQR.'],
      ['03', 'Follow the work', 'See each step, receive drafts and leave feedback right on them.'],
      ['04', 'Receive reviewed files', 'AI checks every requirement and a specialist completes the final review.'],
    ],
    pricingKicker: 'PRICING',
    pricingTitle: 'Clear pricing upfront.',
    pricingSub: 'Revision rounds and delivery dates included. No vague estimates.',
    tabs: { packages: 'Bundles', services: 'Single services' },
    from: 'From',
    days: 'days',
    revisions: 'revisions',
    slaNote: (days: number) => `Target delivery ${days} days after brief and deposit.`,
    book: 'Start this project',
    swipe: 'Swipe for more',
    faqKicker: 'FAQ',
    faqTitle: 'Know before you begin.',
    faqs: [
      ['Is everything made by AI?', 'AI executes and runs a quality checklist. A specialist for each craft reviews the final work before you receive it.'],
      ['How long does delivery take?', 'Every bundle and service lists a target delivery time, counted from a complete brief and deposit. You can follow progress in the app.'],
      ['How many revisions do I get?', 'Included revision rounds are listed on the pricing and your quote. Extra rounds can be added through a supplementary quote.'],
      ['Can the price change midway?', 'No. Your accepted quote is fixed. A supplementary quote only appears if you change the scope or request extra revisions.'],
      ['How do payments work?', 'Pay the deposit through VietQR or monthly credits. The balance is due after final approval and before source files unlock.'],
      ['Do I own the finished work?', 'Yes. Once fully paid, you receive unlimited commercial usage under the project terms.'],
      ['What if I’m not satisfied?', 'Leave feedback on the draft within your included revisions. If you need to stop or ask about a refund, the studio will discuss it with you based on actual progress and your quote’s terms.'],
    ],
    finalKicker: 'HAVE AN IDEA?',
    finalTitle: 'Let’s make it something you can use.',
    finalBody: 'Create a free account, pick a service and get a quote right away. You only pay once you agree.',
    stickyNote: 'Clear pricing · VietQR · Human review',
    footerLine: 'An AI creative studio for small businesses.',
    legal: [['Privacy', '#/bao-mat'], ['Terms', '#/dieu-khoan']],
  },
} as const

const SERVICE_EN: Record<string, { name: string; desc: string }> = {
  logo: { name: 'Minimal brand identity', desc: 'A versatile vector logo system, monochrome version, and social-ready mark.' },
  post: { name: '6-piece social set', desc: 'A cohesive Facebook and Instagram set with editable files and caption ideas.' },
  video: { name: '15-second AI video', desc: 'A vertical TikTok or Reels video crafted from your images and creative direction.' },
  landing: { name: 'Landing page', desc: 'A focused, mobile-first page ready to convert visitors into customers.' },
}

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1616698934831-0f0dfddb512e?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1400'
const REVIEW_IMAGE =
  'https://images.unsplash.com/photo-1724645429135-151152545a89?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=85&w=1200'
const VIDEO_SAMPLE_IMAGE =
  'https://images.unsplash.com/photo-1616698934831-0f0dfddb512e?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=640'
const BRAND_SAMPLE_IMAGE = '/hero-focus.jpg'

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
}

/** Sample artwork for each service. Two use existing photos, two are drawn in CSS so no extra assets are loaded. */
function SampleArt({ index, language }: { index: number; language: Language }) {
  if (index === 0) return <img src={BRAND_SAMPLE_IMAGE} alt={language === 'vi' ? 'Mẫu bộ nhận diện: danh thiếp, bảng màu và moodboard' : 'Identity sample: cards, palette and moodboard'} width={1376} height={768} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover object-[78%_60%]" />
  if (index === 2) return <>
    <img src={VIDEO_SAMPLE_IMAGE} alt={language === 'vi' ? 'Mẫu khung hình video dọc' : 'Vertical video frame sample'} width={640} height={800} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" />
    <span className="absolute inset-0 grid place-items-center"><span className="grid size-14 place-items-center rounded-full bg-studio-dark/70 text-studio-lime backdrop-blur"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="currentColor"><path d="M8 5v14l11-7Z" /></svg></span></span>
    <span className="absolute bottom-3 right-3 rounded-full bg-studio-dark/80 px-2 py-1 font-mono text-[10px]">0:15 · 9:16</span>
  </>
  if (index === 1) return (
    <div aria-hidden="true" className="absolute inset-0 grid grid-cols-3 gap-1.5 bg-studio-paper p-4">
      {['bg-studio-purple', 'bg-studio-lime', 'bg-studio-dark', 'bg-studio-lime', 'bg-studio-dark', 'bg-studio-purple'].map((tone, i) => (
        <span key={i} className={`relative overflow-hidden rounded-lg ${tone}`}>
          <i className={`absolute left-2 top-2 h-1.5 w-8 rounded-full ${tone === 'bg-studio-lime' ? 'bg-studio-dark/70' : 'bg-white/80'}`} />
          <i className={`absolute bottom-2 left-2 h-1 w-5 rounded-full ${tone === 'bg-studio-lime' ? 'bg-studio-dark/40' : 'bg-white/40'}`} />
          {i % 2 === 0 && <i className="absolute -bottom-3 -right-3 size-10 rounded-full bg-white/20" />}
        </span>
      ))}
    </div>
  )
  return (
    <div aria-hidden="true" className="absolute inset-0 bg-studio-purple p-4">
      <div className="h-full overflow-hidden rounded-xl bg-studio-paper text-studio-dark shadow-2xl">
        <div className="flex gap-1 border-b border-studio-dark/10 px-3 py-2">{[0, 1, 2].map(i => <i key={i} className="size-1.5 rounded-full bg-studio-dark/25" />)}</div>
        <div className="grid gap-2 p-3">
          <i className="h-2 w-2/3 rounded-full bg-studio-dark" />
          <i className="h-2 w-1/2 rounded-full bg-studio-dark/70" />
          <i className="h-1.5 w-5/6 rounded-full bg-studio-dark/20" />
          <i className="mt-1 h-5 w-20 rounded-full bg-studio-lime" />
          <div className="mt-2 grid grid-cols-3 gap-1.5">{[0, 1, 2].map(i => <i key={i} className="h-10 rounded-md bg-studio-dark/10" />)}</div>
        </div>
      </div>
    </div>
  )
}

export default function Landing() {
  const [language, setLanguage] = useState<Language>('vi')
  const { db } = useStore()
  const [hasResources, setHasResources] = useState(false)
  const [showSticky, setShowSticky] = useState(false)
  const catalog = activeServices(db)
  const services = catalog.filter(service => !smePackage(service.code))
  const packages = catalog.filter(service => smePackage(service.code))
  const [tab, setTab] = useState<PriceTab>(packages.length > 0 ? 'packages' : 'services')
  const t = COPY[language]
  const start = db.session.client.loggedIn ? '/app/dat-viec' : '/dang-nhap/dat-viec'
  const activeTab: PriceTab = tab === 'packages' && packages.length === 0 ? 'services' : tab === 'services' && services.length === 0 && packages.length > 0 ? 'packages' : tab
  const priced = activeTab === 'packages' ? packages : services
  const tabs = ([['packages', packages.length], ['services', services.length]] as const).filter(([, count]) => count > 0)

  useEffect(() => {
    let active = true
    void getResourceStorefront().then(items => { if (active) setHasResources(items.length > 0) }).catch(() => undefined)
    return () => { active = false }
  }, [])
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])
  useEffect(() => {
    const onScroll = () => setShowSticky(window.scrollY > 520)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const navItems = [['mau-san-pham', t.nav[0]], ['quy-trinh', t.nav[1]], ['bang-gia', t.nav[2]], ['hoi-dap', t.nav[3]]] as const

  return (
    <div className="landing min-h-dvh overflow-x-clip bg-studio-dark text-studio-paper">
      <header className="relative z-40 mx-auto flex h-20 max-w-[1440px] items-center gap-7 px-8 max-md:h-16 max-md:gap-3 max-md:px-4">
        <a href="#/" className="flex min-h-11 items-center gap-3 font-semibold tracking-[-0.03em]">
          <span className="grid size-8 place-items-center rounded-full bg-studio-lime text-studio-dark">
            <Icon name="spark" size={17} />
          </span>
          <span>AI Studio</span>
        </a>
        <nav aria-label={language === 'vi' ? 'Mục trang' : 'Page sections'} className="ml-8 flex gap-7 text-xs text-studio-muted max-lg:hidden">
          {navItems.map(([id, label]) => (
            <a key={id} href={`#${id}`} onClick={(event) => { event.preventDefault(); scrollTo(id) }} className="transition-colors hover:text-studio-paper">
              {label}
            </a>
          ))}
          {hasResources && <a href="#/tai-nguyen" className="transition-colors hover:text-studio-paper">{t.resources}</a>}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-full border border-white/15 p-0.5 text-[11px]" role="group" aria-label="Language">
            {(['vi', 'en'] as const).map((item) => (
              <button key={item} type="button" onClick={() => setLanguage(item)} aria-pressed={language === item} className={`min-h-8 rounded-full px-2.5 uppercase transition-colors ${language === item ? 'bg-studio-paper text-studio-dark' : 'text-studio-muted hover:text-white'}`}>
                {item}
              </button>
            ))}
          </div>
          <Btn kind="plain" onClick={() => navigate(db.session.client.loggedIn ? '/app' : '/dang-nhap')} className="text-studio-paper hover:bg-white/10">
            {db.session.client.loggedIn ? t.enter : t.login}
          </Btn>
          <Btn kind="plain" onClick={() => navigate(start)} aria-label={t.order} className="rounded-full border-studio-lime bg-studio-lime text-studio-dark hover:bg-white max-md:hidden">
            {t.order}
            <Icon name="arrow" size={15} />
          </Btn>
        </div>
      </header>

      <main>
        <section className="relative mx-auto grid max-w-[1440px] grid-cols-[1.2fr_.8fr] items-center gap-10 px-8 pb-16 pt-10 max-lg:grid-cols-1 max-md:gap-8 max-md:px-4 max-md:pb-12 max-md:pt-6">
          <div className="pointer-events-none absolute -left-36 top-8 size-[520px] rounded-full bg-studio-purple/20 blur-[140px]" />
          <div className="relative z-10">
            <p className="landing-reveal mb-6 font-mono text-[11px] tracking-[0.16em] text-studio-lime max-md:mb-4">{t.eyebrow}</p>
            <h1 className="max-w-[900px] text-[clamp(2.9rem,6.6vw,7.5rem)] font-medium leading-[.9] tracking-[-0.06em]">
              {t.hero.map((line, index) => (
                <span key={line} className={`landing-reveal block ${index === 1 ? 'text-studio-lime' : ''}`} style={{ animationDelay: `${100 + index * 90}ms` }}>
                  {line}
                </span>
              ))}
            </h1>
            <div className="landing-reveal mt-8 grid max-w-2xl gap-7 max-md:mt-6 max-md:gap-6" style={{ animationDelay: '380ms' }}>
              <p className="text-lg leading-relaxed text-studio-paper/80 max-md:text-[15px]">{t.intro}</p>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" onClick={() => navigate(start)} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-studio-lime px-6 text-[15px] font-semibold text-studio-dark whitespace-nowrap transition-colors hover:bg-white max-sm:w-full max-sm:justify-center">
                  {t.orderNow}
                  <Icon name="arrow" size={16} />
                </button>
                <button type="button" onClick={() => scrollTo('bang-gia')} className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/25 px-6 text-[15px] font-medium transition-colors whitespace-nowrap hover:border-studio-lime hover:text-studio-lime max-sm:w-full max-sm:justify-center">
                  {t.seePricing}
                </button>
              </div>
              <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[13px] text-studio-muted" aria-label={language === 'vi' ? 'Cam kết' : 'What you get'}>
                {t.trust.map(item => <li key={item} className="flex items-center gap-1.5"><Icon name="check" size={14} className="text-studio-lime" />{item}</li>)}
              </ul>
            </div>
          </div>

          <figure className="landing-reveal relative aspect-[4/5] max-h-[640px] w-full overflow-hidden rounded-[28px] bg-studio-purple max-lg:aspect-[4/3] max-md:aspect-[4/3.4]" style={{ animationDelay: '260ms' }}>
            <img src={HERO_IMAGE} alt={language === 'vi' ? 'Chân dung sáng tạo trong studio' : 'Creative portrait in a studio'} width={1400} height={1750} fetchPriority="high" decoding="async" className="absolute inset-0 size-full object-cover grayscale-[15%]" />
            <div className="absolute inset-0 bg-gradient-to-t from-studio-dark/80 via-transparent to-transparent" />
            <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full bg-studio-dark/80 px-3 py-2 font-mono text-[10px] tracking-[0.12em] backdrop-blur-md">
              <i className="live size-1.5 rounded-full bg-studio-lime" /> {t.illustration}
            </div>
            <figcaption className="absolute inset-x-5 bottom-5 rounded-2xl border border-white/15 bg-studio-dark/85 p-5 backdrop-blur-xl max-md:inset-x-3 max-md:bottom-3 max-md:p-4">
              <div className="mb-4 flex items-start gap-3">
                <span className="grid size-9 flex-none place-items-center rounded-full bg-studio-lime text-studio-dark"><Icon name="spark" size={16} /></span>
                <div className="min-w-0">
                  <b className="block text-sm">{t.draft}</b>
                  <span className="text-xs text-studio-muted">{t.checked}</span>
                </div>
                <span className="ml-auto font-mono text-xs text-studio-lime">72%</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-white/10"><i className="landing-progress block h-full rounded-full bg-studio-lime" /></div>
            </figcaption>
          </figure>
        </section>

        <section id="mau-san-pham" aria-labelledby="landing-samples" className="mx-auto max-w-[1440px] px-8 py-20 max-md:px-4 max-md:py-14">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4 max-md:mb-6">
            <div>
              <p className="mb-4 font-mono text-[11px] tracking-[0.16em] text-studio-lime">{t.samplesKicker}</p>
              <h2 id="landing-samples" className="text-[clamp(2.2rem,4vw,4rem)] leading-[.95] tracking-[-0.05em]">{t.samplesTitle}</h2>
            </div>
            <p className="max-w-sm text-sm text-studio-muted">{t.samplesNote}</p>
          </div>
          <ul className="grid grid-cols-4 gap-4 max-lg:grid-cols-2 max-sm:-mx-4 max-sm:flex max-sm:snap-x max-sm:snap-mandatory max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-2 no-scrollbar">
            {(t.samples as ReadonlyArray<readonly [string, string]>).map(([title, body], index) => (
              <li key={title} className="grid content-start gap-3 max-sm:w-[78%] max-sm:flex-none max-sm:snap-start">
                <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-white/5">
                  <SampleArt index={index} language={language} />
                  <span className="absolute left-3 top-3 rounded-full bg-studio-dark/80 px-2 py-1 font-mono text-[9px] tracking-[0.12em] text-studio-paper backdrop-blur">{t.sampleLabel}</span>
                </div>
                <div>
                  <h3 className="text-lg tracking-[-0.02em]">{title}</h3>
                  <p className="text-sm text-studio-muted">{body}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section id="quy-trinh" aria-labelledby="landing-process" className="mx-auto max-w-[1440px] px-8 py-20 max-md:px-4 max-md:py-14">
          <p className="mb-5 font-mono text-[11px] tracking-[0.16em] text-studio-lime">{t.processKicker}</p>
          <h2 id="landing-process" className="max-w-4xl text-[clamp(2.2rem,5vw,5.5rem)] leading-[.95] tracking-[-0.055em]">{t.processTitle}</h2>
          <ol className="mt-14 grid grid-cols-4 max-lg:grid-cols-2 max-md:mt-8 max-sm:grid-cols-1">
            {(t.steps as ReadonlyArray<readonly [string, string, string]>).map(([number, title, body]) => (
              <li key={number} className="min-h-56 border-l border-white/15 px-6 py-2 first:border-studio-lime max-sm:grid max-sm:min-h-0 max-sm:grid-cols-[2.5rem_1fr] max-sm:gap-x-2 max-sm:border-l-0 max-sm:border-t max-sm:px-0 max-sm:py-4 max-sm:first:border-t-studio-lime">
                <span className="font-mono text-xs text-studio-lime max-sm:pt-1">{number}</span>
                <div>
                  <h3 className="mt-12 text-xl tracking-[-0.03em] max-sm:mt-0 max-sm:text-[17px]">{title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-studio-muted max-sm:mt-1">{body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="duyet-boi-nguoi" aria-labelledby="landing-review" className="bg-studio-lime text-studio-dark">
          <div className="mx-auto grid max-w-[1440px] grid-cols-2 items-center gap-16 px-8 py-24 max-lg:grid-cols-1 max-md:gap-10 max-md:px-4 max-md:py-16">
            <div>
              <p className="mb-5 font-mono text-[11px] tracking-[0.16em]">{t.reviewKicker}</p>
              <h2 id="landing-review" className="max-w-2xl text-[clamp(2.4rem,5.4vw,6rem)] leading-[.9] tracking-[-0.06em]">{t.reviewTitle}</h2>
              <p className="mt-7 max-w-xl text-base leading-relaxed text-studio-dark/70">{t.reviewBody}</p>
              <ul className="mt-8 grid gap-3 text-sm">
                {t.reviewPoints.map((point) => (
                  <li key={point} className="flex items-center gap-3 border-t border-studio-dark/20 pt-3"><Icon name="check" size={16} />{point}</li>
                ))}
              </ul>
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] bg-studio-dark shadow-[0_30px_80px_rgb(0_0_0/.22)]">
              <img src={REVIEW_IMAGE} alt={language === 'vi' ? 'Bản thiết kế đang được góp ý' : 'Creative work under review'} width={1200} height={900} loading="lazy" decoding="async" className="size-full object-cover opacity-90" />
              <span className="absolute left-[42%] top-[30%] grid size-9 max-sm:top-[12%] place-items-center rounded-full border-4 border-white bg-studio-purple text-xs font-semibold text-white shadow-xl">1</span>
              <div className="absolute left-[30%] top-[42%] w-56 rounded-2xl bg-white p-4 text-studio-dark shadow-2xl max-sm:left-4 max-sm:top-[30%] max-sm:w-48 max-sm:p-3">
                <div className="flex items-center gap-2 text-xs font-medium">
                  <span className="grid size-6 place-items-center rounded-full bg-studio-purple text-[9px] text-white">AN</span>
                  Anh<span className="ml-auto text-[10px] text-studio-dark/45">10:42</span>
                </div>
                <p className="mt-2 text-sm">{t.pin}</p>
                <span className="mt-2 inline-flex rounded-full bg-studio-lime px-2 py-1 font-mono text-[9px]">{t.resolved}</span>
              </div>
              <div className="absolute inset-x-5 bottom-5 flex items-center gap-3 rounded-xl bg-studio-dark/90 px-4 py-3 text-white backdrop-blur max-sm:inset-x-3 max-sm:bottom-3">
                <Icon name="eye" size={16} />
                <span className="text-xs">v1</span>
                <div className="h-px flex-1 bg-white/15" />
                <b className="text-xs">v2 · 3/3</b>
              </div>
            </div>
          </div>
        </section>

        <section id="bang-gia" aria-labelledby="landing-pricing" className="mx-auto max-w-[1440px] px-8 py-24 max-md:px-4 max-md:py-16">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-6 max-md:mb-6">
            <div>
              <p className="mb-4 font-mono text-[11px] tracking-[0.16em] text-studio-lime">{t.pricingKicker}</p>
              <h2 id="landing-pricing" className="text-[clamp(2.4rem,5vw,5rem)] leading-[.95] tracking-[-0.055em]">{t.pricingTitle}</h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-studio-muted">{t.pricingSub}</p>
            </div>
            {tabs.length > 1 && (
              <div role="tablist" aria-label={t.pricingKicker} className="flex rounded-full border border-white/15 p-1 max-sm:w-full">
                {tabs.map(([id]) => (
                  <button key={id} id={`pricing-tab-${id}`} type="button" role="tab" aria-selected={activeTab === id} aria-controls="pricing-panel" onClick={() => setTab(id)} className={`min-h-11 rounded-full px-5 text-sm transition-colors max-sm:flex-1 max-sm:px-3 ${activeTab === id ? 'bg-studio-paper font-medium text-studio-dark' : 'text-studio-muted hover:text-studio-paper'}`}>
                    {t.tabs[id]}
                  </button>
                ))}
              </div>
            )}
          </div>
          {priced.length > 0 ? (
            <div id="pricing-panel" role={tabs.length > 1 ? 'tabpanel' : undefined} aria-labelledby={tabs.length > 1 ? `pricing-tab-${activeTab}` : undefined}>
              <ul className={`grid gap-4 ${activeTab === 'packages' ? 'md:grid-cols-3' : 'md:grid-cols-2 xl:grid-cols-4'} max-md:-mx-4 max-md:flex max-md:snap-x max-md:snap-mandatory max-md:overflow-x-auto max-md:px-4 max-md:pb-3 no-scrollbar`}>
                {priced.map((service, index) => {
                  const pack = activeTab === 'packages' ? smePackage(service.code) : undefined
                  const translated = language === 'en' && !pack ? SERVICE_EN[service.code] : null
                  const days = service.slaDays ?? pack?.slaDays
                  return (
                    <li key={service.code} className={`flex flex-col rounded-2xl border p-6 max-md:w-[82%] max-md:flex-none max-md:snap-start ${pack && index === 0 ? 'border-studio-lime/60 bg-white/[0.04]' : 'border-white/15'}`}>
                      <div className="flex items-center justify-between gap-3 font-mono text-[10px] text-studio-muted">
                        <span>0{index + 1}</span>
                        {days ? <span className="flex items-center gap-1"><Icon name="clock" size={12} />{days} {t.days}</span> : null}
                      </div>
                      <h3 className="mt-5 text-2xl leading-tight tracking-[-0.035em]">{translated?.name ?? service.name ?? pack?.name}</h3>
                      <p className="mt-3 text-sm leading-relaxed text-studio-muted">{translated?.desc ?? (service.desc || pack?.description)}</p>
                      <div className="mt-auto grid gap-4 pt-8">
                        <p className="text-xs text-studio-muted">
                          {t.from} <b className="ml-1 text-xl text-studio-paper">{vnd(service.basePrice)}</b>
                          <span className="mt-1 block">{service.includedRevisions} {t.revisions}{days ? ` · ${t.slaNote(days)}` : ''}</span>
                        </p>
                        <button type="button" onClick={() => navigate(start)} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full text-sm font-medium transition-colors ${pack && index === 0 ? 'bg-studio-lime text-studio-dark hover:bg-white' : 'border border-white/20 text-studio-paper hover:border-studio-lime hover:text-studio-lime'}`}>
                          {t.book}
                          <Icon name="arrow" size={14} />
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
              {priced.length > 1 && <p className="mt-2 text-center text-xs text-studio-muted md:hidden" aria-hidden="true">{t.swipe} →</p>}
            </div>
          ) : (
            <p className="rounded-2xl border border-white/15 p-6 text-sm text-studio-muted">{language === 'vi' ? 'Bảng giá đang được cập nhật. Bạn vẫn có thể đặt việc để nhận báo giá.' : 'Pricing is being updated. You can still start a project to get a quote.'}</p>
          )}
        </section>

        <section id="hoi-dap" aria-labelledby="landing-faq" className="mx-auto grid max-w-[1440px] grid-cols-[.8fr_1.2fr] gap-12 px-8 pb-24 max-lg:grid-cols-1 max-md:gap-6 max-md:px-4 max-md:pb-16">
          <div>
            <p className="mb-4 font-mono text-[11px] tracking-[0.16em] text-studio-lime">{t.faqKicker}</p>
            <h2 id="landing-faq" className="text-[clamp(2.2rem,4vw,4rem)] leading-[.95] tracking-[-0.05em]">{t.faqTitle}</h2>
          </div>
          <div className="border-b border-white/15">
            {(t.faqs as ReadonlyArray<readonly [string, string]>).map(([question, answer]) => (
              <details key={question} className="group border-t border-white/15">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-[16px] font-medium [&::-webkit-details-marker]:hidden">
                  {question}
                  <span aria-hidden="true" className="grid size-8 flex-none place-items-center rounded-full border border-white/20 transition-transform group-open:rotate-45"><Icon name="plus" size={14} /></span>
                </summary>
                <p className="landing-faq-enter pb-5 pr-12 text-sm leading-relaxed text-studio-muted max-sm:pr-0">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="landing-final" className="mx-4 mb-4 rounded-[32px] bg-studio-paper px-8 py-24 text-center text-studio-dark max-md:px-4 max-md:py-16">
          <p className="mb-6 font-mono text-[11px] tracking-[0.16em] text-studio-purple">{t.finalKicker}</p>
          <h2 id="landing-final" className="mx-auto max-w-5xl text-[clamp(2.4rem,6.5vw,7rem)] leading-[.9] tracking-[-0.06em]">{t.finalTitle}</h2>
          <p className="mx-auto mt-7 max-w-lg text-sm text-studio-dark/60">{t.finalBody}</p>
          {/* Plain button: Btn's ghost kind forces bg-white, which hid the white label (B12/B13 screenshot bug). */}
          <button type="button" onClick={() => navigate(start)} className="mt-9 inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-studio-dark bg-studio-dark px-7 text-[15px] font-medium whitespace-nowrap text-white transition-colors hover:bg-studio-purple">
            {t.orderNow}
            <Icon name="arrow" size={15} />
          </button>
        </section>
      </main>

      <footer className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-6 px-8 py-10 text-xs text-studio-muted max-md:px-4 max-md:pb-28">
        <a href="#/" className="flex items-center gap-2 font-medium text-studio-paper">
          <span className="grid size-7 place-items-center rounded-full bg-studio-lime text-studio-dark"><Icon name="spark" size={13} /></span>
          AI Studio
        </a>
        <span>{t.footerLine}</span>
        <div className="ml-auto flex flex-wrap gap-5">
          {(t.legal as ReadonlyArray<readonly [string, string]>).map(([label, href]) => <a key={href} href={href} className="hover:text-studio-paper">{label}</a>)}
          <a href="#/admin" className="hover:text-studio-paper">Cổng Studio</a>
        </div>
        <a href="#/hoan-tien">Chính sách hoàn tiền / hủy</a>
      </footer>

      <div data-testid="landing-sticky-cta" aria-hidden={!showSticky} className={`fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-studio-dark/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md transition-transform duration-300 md:hidden ${showSticky ? 'translate-y-0' : 'pointer-events-none translate-y-full'}`}>
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-[12px] leading-snug text-studio-muted">{t.stickyNote}</p>
          <button type="button" tabIndex={showSticky ? 0 : -1} onClick={() => navigate(start)} className="inline-flex min-h-11 flex-none items-center gap-1.5 rounded-full bg-studio-lime px-5 text-sm font-semibold text-studio-dark">
            {t.orderNow}
            <Icon name="arrow" size={14} />
          </button>
        </div>
      </div>
    </div>
  )
}
