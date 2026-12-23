import { lobby } from './lobby.ts'
import type { Database } from './lobby.ts'

// The build embeds the Vite output, preserving the original URL of every
// asset. Only the requested file is decoded, so selecting a stage is lazy.
declare const RESOURCE_FILES: Record<
  string,
  readonly [type: string, gzipped: boolean, etag: string, base64: string]
>
interface Bindings {
  DB: Database
}

function asset(request: Request, path: string) {
  const head = request.method === 'HEAD'
  if (!head && request.method !== 'GET')
    return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  if (path === '/') path = '/index.html'
  if (!Object.hasOwn(RESOURCE_FILES, path)) return new Response('Not found', { status: 404 })
  const [type, compressed, etag, base64] = RESOURCE_FILES[path]
  const headers = new Headers({
    'content-type': type,
    'x-content-type-options': 'nosniff',
    'cache-control': path.startsWith('/assets/')
      ? 'private, max-age=31536000, immutable'
      : path.startsWith('/art/')
        ? 'private, max-age=3600, must-revalidate'
        : 'private, no-cache',
    etag: etag,
    'referrer-policy': 'same-origin',
  })
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers })
  if (head) return new Response(null, { headers })
  const raw = atob(base64)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  if (!compressed) return new Response(bytes, { headers })
  const stream = new Response(bytes).body!.pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream, { headers })
}

export default {
  async fetch(request: Request, env: Bindings) {
    const path = new URL(request.url).pathname
    if (path === '/api/arena') return lobby(request, env.DB)
    return asset(request, path)
  },
}
