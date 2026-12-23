import { lobby } from './lobby.ts'
import { database } from './sqlite.mjs'
import { Readable } from 'node:stream'
export function middleware(filename) {
  const db = database(filename)
  async function handler(req, res, next) {
    if (req.url?.split('?')[0] !== '/api/arena') return next()
    try {
      const input = new Request('http://' + req.headers.host + '/api/arena', {
        method: req.method,
        headers: req.headers,
        body: req.method === 'POST' ? Readable.toWeb(req) : undefined,
        duplex: 'half',
      })
      const out = await lobby(input, db)
      res.writeHead(out.status, Object.fromEntries(out.headers))
      res.end(Buffer.from(await out.arrayBuffer()))
    } catch {
      res.writeHead(400)
      res.end()
    }
  }
  return { handler, close: () => db.close() }
}
