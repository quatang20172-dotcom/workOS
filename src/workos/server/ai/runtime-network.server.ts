// Check both address families before sending credentials to a user-configured hostname.
export function isPublicRuntimeIp(ip: string) {
  if (ip.includes(':')) return /^[23][0-9a-f]{3}:/i.test(ip) && !/^2001:(?:db8|0:|2:)/i.test(ip)
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some(p => !Number.isInteger(p) || p < 0 || p > 255)) return false
  const [a,b] = parts
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && [0,168].includes(b) || a === 100 && b >= 64 && b <= 127 || a === 198 && [18,19,51].includes(b) || a === 203 && b === 0)
}
export async function verifyRuntimeHost(base: string) {
  const hostname = new URL(base).hostname
  const answers = await Promise.all(['A', 'AAAA'].map(async type => {
    const response = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=${type}`, { redirect: 'manual', signal: AbortSignal.timeout(8000) })
    if (!response.ok) throw new Error('Không kiểm tra được địa chỉ máy chủ.')
    const data = await response.json() as { Status?: number; Answer?: { type: number; data: string }[] }
    if (data.Status !== 0) throw new Error('Không tìm thấy tên miền máy chủ.')
    return (data.Answer ?? []).filter(a => a.type === 1 || a.type === 28).map(a => a.data)
  }))
  const addresses = answers.flat()
  if (!addresses.length || addresses.some(ip => !isPublicRuntimeIp(ip))) throw new Error('Máy chủ trỏ đến địa chỉ nội bộ hoặc không hợp lệ; dùng kết nối HTTPS được bảo vệ.')
}