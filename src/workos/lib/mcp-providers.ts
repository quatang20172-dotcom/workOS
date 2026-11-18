// Official endpoint: https://learn.microsoft.com/en-us/training/support/mcp
export const microsoftLearnMcp = {
  name: 'Microsoft Learn',
  url: 'https://learn.microsoft.com/api/mcp',
  documentation: 'https://learn.microsoft.com/en-us/training/support/mcp',
}
// Fixed provider endpoint only; arbitrary connections still require public DNS screening.
export function isOfficialMcpEndpoint(url: string) {
  const u = new URL(url)
  return u.origin === 'https://learn.microsoft.com' && u.pathname === '/api/mcp' && !u.search && !u.hash && !u.username && !u.password
}