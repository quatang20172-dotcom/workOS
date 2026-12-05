export function generateTemporaryPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return 'Aa1!' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}
