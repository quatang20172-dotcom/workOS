const BANK_CODES: Array<[string[], string]> = [
  [['mb bank', 'mbbank', 'quân đội', 'quan doi', '970422'], 'MB'],
  [['vietcombank', 'vcb', 'ngoại thương', 'ngoai thuong', '970436'], 'VCB'],
  [['techcombank', 'tcb', 'kỹ thương', 'ky thuong', '970407'], 'TCB'],
  [['acb', 'á châu', 'a chau', '970416'], 'ACB'],
  [['tpbank', 'tpb', 'tiên phong', 'tien phong', '970423'], 'TPB'],
  [['vpbank', 'vpb', 'việt nam thịnh vượng', '970432'], 'VPB'],
  [['bidv', 'đầu tư và phát triển', '970418'], 'BIDV'],
  [['vietinbank', 'icb', 'công thương', 'cong thuong', '970415'], 'ICB'],
  [['sacombank', 'stb', 'sài gòn thương tín', '970403'], 'STB'],
  [['vib', 'quốc tế', 'quoc te', '970441'], 'VIB'],
  [['msb', 'hàng hải', 'hang hai', '970426'], 'MSB'],
  [['ocb', 'phương đông', 'phuong dong', '970448'], 'OCB'],
  [['shb', 'sài gòn hà nội', '970443'], 'SHB'],
  [['hdbank', 'hdb', 'phát triển tp', '970437'], 'HDB'],
  [['agribank', 'vba', 'nông nghiệp', '970405'], 'VBA'],
]

export function resolveVietQrBankCode(bankName?: string | null): string | null {
  const raw = String(bankName ?? '').trim()
  if (!raw) return null
  const lower = raw.toLowerCase()
  for (const [keywords, code] of BANK_CODES) {
    if (keywords.some((kw) => lower.includes(kw))) return code
  }
  const token = raw.split(/[\s·-]+/)[0]?.toUpperCase() ?? ''
  if (/^[A-Z0-9]{2,10}$/.test(token)) return token
  return null
}

export function buildVietQrUrl(input: {
  bankName?: string | null
  bankAccount?: string | null
  accountName?: string | null
  amount: number
  ref?: string | null
}): string | null {
  const bankCode = resolveVietQrBankCode(input.bankName)
  const accountNo = String(input.bankAccount ?? '').replace(/[^a-zA-Z0-9]/g, '')
  const amount = Math.max(0, Math.round(Number(input.amount) || 0))
  const ref = String(input.ref ?? '').trim()
  if (!bankCode || !accountNo || amount <= 0 || !ref) return null

  const params = new URLSearchParams({
    amount: String(amount),
    addInfo: ref,
  })
  const accountName = String(input.accountName ?? '').trim()
  if (accountName) {
    params.set('accountName', accountName)
  }
  return `https://img.vietqr.io/image/${encodeURIComponent(bankCode)}-${encodeURIComponent(accountNo)}-compact2.png?${params.toString()}`
}
