import ProfileMenu from '../components/ProfileMenu'
import { logoutAppUser } from '@/workos/actions/appAuth'
import { OwnerInvoices } from '../components/BillingPanel'
import { useStore } from '../store'
import { navigate } from '../router'
import { Btn, Page, PageHead } from '../ui'
export default function ShopInvoices() {
  const { logout } = useStore()
  return <Page max={960}><PageHead title="Hóa đơn cửa hàng" end={<><ProfileMenu /><Btn onClick={async () => { await logoutAppUser(); logout(); navigate('/cua-hang/dang-nhap') }}>Đăng xuất</Btn></>} /><OwnerInvoices /><a href="#/app/agent" className="text-[13px] text-accent">Quản lý cửa hàng</a></Page>
}