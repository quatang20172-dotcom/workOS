import { expect,it } from 'vitest'
import { isOfficialMcpEndpoint } from './mcp-providers'
it('trusts only the exact official HTTPS endpoint',()=>{
  expect(isOfficialMcpEndpoint('https://learn.microsoft.com/api/mcp')).toBe(true)
  for(const url of ['https://learn.microsoft.com.evil.test/api/mcp','http://learn.microsoft.com/api/mcp','https://learn.microsoft.com:444/api/mcp','https://learn.microsoft.com/api/mcp?url=http://127.0.0.1','https://learn.microsoft.com/redirect','https://user:pass@learn.microsoft.com/api/mcp']) expect(isOfficialMcpEndpoint(url)).toBe(false)
})