/**
 * After a deploy the old build's hashed chunks are gone, so a tab opened before the deploy fails to
 * lazy-load the next screen ("Failed to fetch dynamically imported module"). Reload once to pick up the
 * new build; the session guard stops a reload loop when the chunk is missing for another reason.
 */
const KEY = 'workos:chunk-reload-at'
const WINDOW_MS = 60_000

export function isChunkLoadError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '')
  return /ChunkLoadError|Loading chunk|dynamically imported module|Importing a module script failed|error loading dynamically imported module|Unable to preload CSS/i.test(text)
}

/** Reloads the page once per minute at most; returns whether a reload was started. */
export function reloadForNewBuild(storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = safeSession(), reload: () => void = () => window.location.reload(), now = Date.now()): boolean {
  const last = Number(storage?.getItem(KEY) ?? 0)
  if (last && now - last < WINDOW_MS) return false
  try { storage?.setItem(KEY, String(now)) } catch { /* storage unavailable: still reload once */ }
  reload()
  return true
}

/** Wraps a lazy import so a stale-build chunk failure reloads the page instead of breaking the screen. */
export function loadChunk<T>(load: () => Promise<T>): Promise<T> {
  return load().catch((error: unknown) => {
    if (typeof window !== 'undefined' && isChunkLoadError(error) && reloadForNewBuild()) return new Promise<T>(() => undefined)
    throw error
  })
}

let installed = false
/** Vite reports failed module preloads on window; treat them the same way. */
export function installChunkReloadHandler() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('vite:preloadError', event => {
    if (reloadForNewBuild()) event.preventDefault()
  })
}

function safeSession(): Storage | undefined {
  try { return typeof window === 'undefined' ? undefined : window.sessionStorage } catch { return undefined }
}
