import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const scratch = await mkdtemp(join(tmpdir(), 'workos-e2e-'))
const viteEntry = fileURLToPath(new URL('./vite.mjs', import.meta.url))
const retainedEnv = new Set(['PATH', 'HOME', 'SystemRoot', 'TEMP', 'TMP', 'TMPDIR'])

try {
  for (const key of Object.keys(process.env)) if (!retainedEnv.has(key)) delete process.env[key]
  process.env.NODE_ENV = 'development'
  process.env.REVIEW_LINK_SECRET = randomBytes(32).toString('hex')
  process.env.VITE_SUPABASE_URL = 'https://supabase.example.test'
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'local-e2e-placeholder'
  process.chdir(scratch)

  const { seed } = await import('./seed')
  await seed()

  const child = spawn('node', [viteEntry], { stdio: 'inherit' })
  const stop = () => child.kill('SIGTERM')
  process.on('SIGTERM', stop)
  process.on('SIGINT', stop)
  process.exitCode = await new Promise<number>((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', (code, signal) => resolve(code ?? (signal === 'SIGTERM' ? 0 : 1)))
  })
  process.off('SIGTERM', stop)
  process.off('SIGINT', stop)
} finally {
  process.chdir(tmpdir())
  await rm(scratch, { recursive: true, force: true })
}
