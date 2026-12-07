import { useEffect, useState } from 'react'
import { getOwnProfile } from '@/workos/actions/profile'
import type { ProfileView } from '@/workos/lib/profile'

export const PROFILE_UPDATED = 'workos:profile-updated'
export default function ProfileMenu() {
  const [profile, setProfile] = useState<ProfileView | null>(null)
  useEffect(() => {
    let alive = true
    const load = () => { void getOwnProfile().then(value => { if (alive) setProfile(value) }).catch(() => { if (alive) setProfile(null) }) }
    load()
    const timer = setInterval(load, 240000)
    window.addEventListener(PROFILE_UPDATED, load)
    window.addEventListener('focus', load)
    return () => { alive = false; clearInterval(timer); window.removeEventListener(PROFILE_UPDATED, load); window.removeEventListener('focus', load) }
  }, [])
  return <details className="relative shrink-0">
    <summary aria-label="Menu người dùng" className="flex items-center justify-center gap-2 cursor-pointer min-h-11 max-sm:min-w-11 list-none text-xs">
      {profile?.avatarUrl ? <img src={profile.avatarUrl} alt="" className="size-7 rounded-full object-cover" /> : <span className="size-7 rounded-full bg-hover grid place-items-center text-2xs font-medium" aria-hidden="true">{profile?.data.name.slice(0, 2).toUpperCase() || 'HS'}</span>}
      <span className="max-w-24 truncate max-sm:sr-only">{profile?.data.name || 'Hồ sơ'}</span>
    </summary>
    <div className="absolute right-0 top-full w-48 bg-white shadow-lg border border-line rounded-r z-50"><a href="#/ho-so" className="block px-4 py-3 text-sm min-h-11" onClick={e => e.currentTarget.closest('details')?.removeAttribute('open')}>Hồ sơ của tôi</a></div>
  </details>
}
