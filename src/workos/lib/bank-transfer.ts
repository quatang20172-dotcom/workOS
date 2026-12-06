type BankDetails = { bankName?: unknown; bankAccount?: unknown; accountName?: unknown }

export function hasBankTransfer(details?: BankDetails) {
  const number = typeof details?.bankAccount === 'string' ? details.bankAccount.replace(/\s/g, '') : ''
  return Boolean(typeof details?.bankName === 'string' && details.bankName.trim() && typeof details.accountName === 'string' && details.accountName.trim() && /^\d+$/.test(number) && number !== '090123456789')
}
