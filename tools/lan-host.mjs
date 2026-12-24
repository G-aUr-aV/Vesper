// Packaged next to arena.mjs by tools/lan-pack.mjs. No npm dependencies.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { Readable } from 'node:stream'
import { database } from './server/sqlite.mjs'
import arena from './arena.mjs'

const privateIP = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n && n.family === 'IPv4' && !n.internal && privateIP(n.address))
  .map((n) => n.address)
const host = process.argv[2] || (addresses.length === 1 ? addresses[0] : '')
if (host !== '127.0.0.1' && !addresses.includes(host)) {
  console.error(
    'Join your trusted hotspot. Pick its local address from this list and run the matching command.',
  )
  for (const ip of addresses) console.error('node play.mjs ' + ip)
  process.exit(1)
}
const origin = 'http://' + host + ':8188'
const DB = database()
const server = createServer(async (req, res) => {
  const remote = req.socket.remoteAddress
  if (
    req.headers.host !== host + ':8188' ||
    (!privateIP(remote) && remote !== '127.0.0.1') ||
    (req.headers.origin && req.headers.origin !== origin) ||
    req.headers['sec-fetch-site'] === 'cross-site'
  ) {
    res.writeHead(403).end()
    return
  }
  try {
    const method = req.method
    if (!['GET', 'HEAD', 'POST'].includes(method)) return res.writeHead(405).end()
    const url = new URL(req.url, origin)
    if (url.origin !== origin) return res.writeHead(403).end()
    const input = new Request(url, {
      method,
      headers: req.headers,
      body: method === 'POST' ? Readable.toWeb(req) : undefined,
      duplex: 'half',
    })
    const out = await arena.fetch(input, { DB })
    const headers = Object.fromEntries(out.headers)
    headers['referrer-policy'] = 'no-referrer'
    headers['x-frame-options'] = 'DENY'
    if (method === 'GET' && out.ok && headers['content-type']?.startsWith('text/html')) {
      const html = (await out.text()).replace('<html ', '<html data-lan ')
      delete headers.etag
      headers['cache-control'] = 'no-store'
      res.writeHead(200, headers).end(html)
    } else {
      const body = Buffer.from(await out.arrayBuffer())
      res.writeHead(out.status, headers).end(body)
    }
  } catch {
    res.writeHead(400).end()
  }
})
server.on('error', (err) => {
  console.error('Could not start Vesper:', err.message)
  process.exitCode = 1
})
server.listen(8188, host, () => {
  console.log('Vesper Aftershock · Use only on a trusted private network.')
  console.log('Open on both devices: ' + origin + '/')
  console.log(
    'Choose Online, then create or join a private room. Ctrl+C stops the host and clears its in-memory data.',
  )
})
