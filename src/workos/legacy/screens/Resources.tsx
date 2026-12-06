import { useEffect, useMemo, useState, useTransition } from 'react'
import { createResourcePurchase, trackResourceDownload, getMyResourceLibrary, getResourceStorefront, type LibraryItem } from '@/workos/actions/resources'
import type { StorefrontProduct } from '@/workos/lib/digital-products'
import { navigate } from '../router'
import { useStore } from '../store'
import { Btn, Empty, Icon, Page, PageHead, vnd } from '../ui'

type Filter = 'all' | StorefrontProduct['type']

const typeCopy: Record<StorefrontProduct['type'], string> = {
  file: 'Tệp số',
  coupon: 'Coupon',
  deal: 'Deal',
}

function Cover({ product }: { product: Pick<StorefrontProduct, 'name' | 'type' | 'cover'> }) {
  return product.cover ? (
    <div className="relative aspect-[3/2] overflow-hidden bg-soft">
      <img src={product.cover.url} alt={product.cover.alt} width={product.cover.width} height={product.cover.height} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
    </div>
  ) : (
    <div className="aspect-[3/2] grid place-items-center bg-soft text-ink-3">
      <span className="size-12 rounded-r2 bg-white border border-line grid place-items-center"><Icon name={product.type === 'file' ? 'file' : product.type === 'coupon' ? 'card' : 'spark'} size={22} /></span>
    </div>
  )
}

export default function Resources({ embedded = false, selectedSlug }: { embedded?: boolean; selectedSlug?: string }) {
  const { db, syncApp } = useStore()
  const signedIn = db.session.client.loggedIn
  const credit = db.ledger.filter((entry) => entry.customer === db.me).reduce((sum, entry) => sum + entry.delta, 0)
  const [products, setProducts] = useState<StorefrontProduct[]>([])
  const [library, setLibrary] = useState<LibraryItem[]>([])
  const [filter, setFilter] = useState<Filter>('all')
  const [view, setView] = useState<'store' | 'library'>(selectedSlug === 'cua-toi' ? 'library' : 'store')
  const [loading, setLoading] = useState(true)
  const [retry, setRetry] = useState(0)
  const [pendingSlug, setPendingSlug] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [pending, startTransition] = useTransition()

  const loadLibrary = async () => {
    if (!signedIn) return
    const result = await getMyResourceLibrary()
    if (result.ok) setLibrary(result.items)
  }

  useEffect(() => {
    let active = true
    setLoading(true); setError('')
    void getResourceStorefront().then((items) => { if (active) setProducts(items) }).catch(() => { if (active) setError('Không tải được tài nguyên. Vui lòng thử lại.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [retry])
  useEffect(() => { void loadLibrary() }, [signedIn])

  const visible = useMemo(() => products.filter((product) => filter === 'all' || product.type === filter), [filter, products])
  const buy = (product: StorefrontProduct, useCredit: boolean) => {
    if (!signedIn) { navigate('/dang-nhap'); return }
    setError('')
    setPendingSlug(product.slug)
    startTransition(async () => {
      const result = await createResourcePurchase(product.slug, useCredit)
      if (!result.ok) { setError(result.error); setPendingSlug(''); return }
      await syncApp()
      if (result.paymentId) navigate(`/app/thanh-toan/${result.paymentId}`)
      else {
        await loadLibrary()
        setView('library')
        navigate('/app/tai-nguyen/cua-toi')
      }
      setPendingSlug('')
    })
  }

  const content = (
    <>
      {(products.length > 0 || library.length > 0 || embedded) && <div className="flex gap-5 border-b border-line">
        <button type="button" onClick={() => { setView('store'); if (embedded) navigate('/app/tai-nguyen') }} className={`pb-2.5 text-[13px] min-h-10 ${view === 'store' ? 'font-medium border-b-2 border-ink' : 'text-ink-3'}`}>Khám phá</button>
        <button type="button" onClick={() => signedIn ? (setView('library'), embedded && navigate('/app/tai-nguyen/cua-toi')) : navigate('/dang-nhap')} className={`pb-2.5 text-[13px] min-h-10 ${view === 'library' ? 'font-medium border-b-2 border-ink' : 'text-ink-3'}`}>Kho của tôi{signedIn && library.length ? ` · ${library.length}` : ''}</button>
      </div>}
      {error && <p role="alert" className="text-[13px] text-warn bg-warn/10 rounded-r px-3 py-2">{error}</p>}
      {view === 'store' ? (
        <>
          {products.length > 0 && <div className="flex items-center gap-2 flex-wrap">
            {([
              ['all', 'Tất cả'],
              ['file', 'Tệp số'],
              ['coupon', 'Coupon'],
              ['deal', 'Deal'],
            ] as const).filter(([id]) => id === 'all' || products.some(product => product.type === id)).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setFilter(id)} className={`min-h-8 px-3 rounded-full border text-[13px] ${filter === id ? 'bg-ink text-white border-ink' : 'border-line hover:bg-soft'}`}>{label}</button>
            ))}
          </div>}
          {loading ? <p className="text-[13px] text-ink-3">Đang tải tài nguyên…</p> : visible.length === 0 ? (
            error ? <Btn onClick={() => setRetry(value => value + 1)}>Thử tải lại</Btn> : <Empty text={products.length ? 'Chưa có tài nguyên trong nhóm này. Bạn có thể chọn nhóm khác.' : 'Tài nguyên mới đang được chuẩn bị. Bạn hãy quay lại sau nhé.'} hint="" />
          ) : (
            <ul className="grid grid-cols-3 max-lg:grid-cols-2 max-sm:grid-cols-1 gap-4">
              {visible.map((product) => (
                <li key={product.id} className="border border-line rounded-r2 overflow-hidden bg-white flex flex-col">
                  <Cover product={product} />
                  <div className="p-4 grid gap-3 flex-1 content-start">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-accent font-medium">{typeCopy[product.type]}</span>
                      {product.featured && <span className="text-xs text-ink-3">Nổi bật</span>}
                      {product.partnerName && <span className="ml-auto text-xs text-ink-3">{product.partnerName}</span>}
                    </div>
                    <div className="grid gap-1"><h2 className="text-base">{product.name}</h2><p className="text-[13px] text-ink-3 line-clamp-2">{product.summary}</p></div>
                    {!!product.tags.length && <div className="flex gap-1.5 flex-wrap">{product.tags.slice(0, 3).map((tag) => <span key={tag} className="text-xs px-2 py-1 rounded bg-soft text-ink-2">{tag}</span>)}</div>}
                    <div className="mt-auto pt-2 grid gap-2">
                      <p><span className="text-lg font-medium">{vnd(product.price)}</span>{product.compareAtPrice && product.compareAtPrice > product.price ? <span className="text-xs text-ink-3 line-through ml-2">{vnd(product.compareAtPrice)}</span> : null}</p>
                      <div className="flex gap-2">
                        <Btn kind="primary" className="flex-1" disabled={pending && pendingSlug === product.slug} onClick={() => buy(product, false)}>{pending && pendingSlug === product.slug ? 'Đang xử lý…' : signedIn ? 'Mua ngay' : 'Đăng nhập để mua'}</Btn>
                        {signedIn && credit >= product.price && <Btn aria-label="Mua bằng credit" onClick={() => buy(product, true)}><Icon name="card" size={14} /> Credit</Btn>}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : !signedIn ? <Empty text="Vui lòng đăng nhập để xem tài nguyên đã mua." cta={<Btn kind="primary" onClick={() => navigate('/dang-nhap')}>Đăng nhập</Btn>} /> : library.length === 0 ? (
        <Empty text="Kho của bạn đang trống. Tài nguyên sẽ xuất hiện ở đây ngay sau khi thanh toán." hint="Bạn có thể quay lại sau để xem tài nguyên mới." cta={products.length > 0 ? <Btn onClick={() => setView('store')}>Khám phá tài nguyên</Btn> : undefined} />
      ) : (
        <ul className="grid gap-3">
          {library.map((item) => (
            <li key={item.purchaseId} className="border border-line rounded-r2 p-4 grid grid-cols-[96px_minmax(0,1fr)_auto] max-sm:grid-cols-[72px_1fr] gap-4 items-center">
              <div className="rounded-r overflow-hidden"><Cover product={item.product} /></div>
              <div className="min-w-0 grid gap-1"><p className="text-xs text-ink-3">{typeCopy[item.product.type]} · {item.code}</p><h2 className="text-sm">{item.product.name}</h2><p className="text-xs text-ink-3 truncate">{item.redemptionInstructions || item.product.summary}</p></div>
              <div className="max-sm:col-span-2 max-sm:pl-[88px] flex gap-2 justify-end">
                {item.status !== 'fulfilled' ? <span className="text-[13px] text-warn">Đang chờ thanh toán</span> : item.downloadUrl ? (
                  <Btn kind="primary" onClick={async () => { const result = await trackResourceDownload(item.purchaseId); if (result.ok && result.url) window.open(result.url, '_blank', 'noopener,noreferrer') }}><Icon name="file" size={14} /> Tải tệp</Btn>
                ) : item.deliveredCode ? (
                  <Btn kind="primary" onClick={() => { void navigator.clipboard.writeText(item.deliveredCode!); setCopied(item.purchaseId); setTimeout(() => setCopied(''), 1600) }}><Icon name={copied === item.purchaseId ? 'check' : 'copy'} size={14} /> {copied === item.purchaseId ? 'Đã chép' : item.deliveredCode}</Btn>
                ) : item.redemptionUrl ? (
                  <a href={item.redemptionUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-r bg-ink text-white text-[13px] font-medium">Nhận deal <Icon name="arrow" size={14} /></a>
                ) : <span className="text-[13px] text-ink-3">Đang chuẩn bị</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  )

  if (embedded) return <Page><PageHead title="Kho tài nguyên" sub="Template, tệp số, coupon và deal dành cho công việc kinh doanh." />{content}</Page>
  return (
    <div className="min-h-dvh bg-white">
      <header className="h-14 px-6 max-sm:px-4 border-b border-line flex items-center gap-3 sticky top-0 bg-white/95 z-30">
        <a href="#/" className="inline-flex items-center gap-2 text-sm font-medium"><span className="size-7 rounded-r bg-ink text-white grid place-items-center"><Icon name="spark" size={15} /></span>AI Studio</a>
        <a href="#/" className="ml-auto text-[13px] text-ink-3 hover:text-ink">Trang chủ</a>
        {(products.length > 0 || library.length > 0) && <Btn kind="primary" onClick={() => navigate(signedIn ? '/app/tai-nguyen/cua-toi' : '/dang-nhap')}>{signedIn ? 'Vào kho của tôi' : 'Đăng nhập'}</Btn>}
      </header>
      <main className="max-w-[1180px] mx-auto px-6 max-sm:px-4 py-10 grid gap-7">
        <div className="max-w-2xl grid gap-2"><p className="text-xs font-mono text-accent">KHO TÀI NGUYÊN</p><h1 className="text-3xl max-sm:text-2xl">{products.length ? 'Tài nguyên sẵn dùng để làm nhanh hơn và bán tốt hơn.' : 'Kho tài nguyên'}</h1>{products.length > 0 && <p className="text-sm text-ink-3">Mua một lần, nhận ngay trong tài khoản. Thanh toán bằng VietQR hoặc credit AI Studio.</p>}</div>
        {content}
      </main>
    </div>
  )
}
