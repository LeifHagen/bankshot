import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { roomPath } from '../src/multiplayer/constants.ts'
interface Room {
  host: WebSocket
  guest?: WebSocket | null
  created: number
}
import { randomInt } from 'node:crypto'
import { createServer } from 'node:http'
import { gzipSync } from 'node:zlib'

import { type WebSocket, WebSocketServer } from 'ws'

import { loadAssets, serveAsset } from './assets.ts'
export function createOnlineServer(
  html: string,
  assets: ReturnType<typeof loadAssets> = new Map(),
) {
  const rooms = new Map<string, Room>(),
    attempts = new Map<string, number>()
  const body = gzipSync(
    html.replace(
      '<title>',
      '<meta name="bankshot-online" content="v1"><title>',
    ),
  )
  const server = createServer((req, res) => {
    if (req.url === '/health') return void res.writeHead(200).end('OK')
    if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD'))
      return void res.writeHead(404).end()
    const asset = assets.get(req.url)
    if (asset) return serveAsset(req, res, asset)
    if (req.url !== '/') return void res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Encoding': 'gzip',
      'Content-Length': body.length,
      'Cache-Control': 'no-cache',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(body)
  })
  const sockets = new WebSocketServer({
    noServer: true,
    maxPayload: 256 * 1024,
    perMessageDeflate: false,
  })
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  function roomCode() {
    return Array.from(
      { length: 6 },
      () => alphabet[randomInt(alphabet.length)],
    ).join('')
  }
  server.on('upgrade', (req, socket, head) => {
    const ip = req.socket.remoteAddress ?? ''
    const origin = req.headers.origin
    if (
      req.url !== roomPath ||
      !origin ||
      ![`https://${req.headers.host}`, `http://${req.headers.host}`].includes(
        origin,
      ) ||
      sockets.clients.size >= 256 ||
      (attempts.get(ip) || 0) >= 90
    )
      return void socket.destroy()
    attempts.set(ip, (attempts.get(ip) || 0) + 1)
    sockets.handleUpgrade(req, socket, head, (ws) => {
      const timeout = setTimeout(() => ws.terminate(), 8000)
      ws.on('error', () => ws.terminate())
      ws.on('close', () => clearTimeout(timeout))
      ws.once('message', (invite, binaryInvite) => {
        clearTimeout(timeout)
        if (!Buffer.isBuffer(invite) || binaryInvite || invite.length > 6)
          return ws.close(4001)
        const request = invite.toString(),
          host = request === 'new'
        let code = request
        if (host) {
          do {
            code = roomCode()
          } while (rooms.has(code))
          rooms.set(code, { host: ws, created: Date.now() })
        }
        const room = rooms.get(code)
        if (!room) return ws.close(4001)
        if (!host && room.guest) return ws.close(4002)
        if (!host) room.guest = ws
        ws.on('close', () => {
          if (rooms.get(code) !== room) return
          if (host) {
            rooms.delete(code)
            room.guest?.close(4003, 'Host left')
          } else {
            room.guest = null
            room.host.send(JSON.stringify({ type: 'left' }))
          }
        })
        ws.send(JSON.stringify({ type: 'welcome', code }))
        if (!host)
          for (const player of [room.host, ws])
            player.send(JSON.stringify({ type: 'paired' }))
        let since = Date.now(),
          messages = 0,
          bytes = 0
        ws.on('message', (data, binary) => {
          if (Date.now() - since >= 1000) {
            since = Date.now()
            messages = bytes = 0
          }
          if (!Buffer.isBuffer(data)) return ws.close(4004)
          bytes += data.length
          if (
            binary ||
            ++messages > 180 ||
            bytes > (host ? 4 * 1024 * 1024 : 128 * 1024)
          )
            return ws.close(4004)
          const peer = host ? room.guest : room.host
          if (!peer || peer.readyState !== 1) return
          let msg: unknown
          try {
            msg = JSON.parse(data.toString())
          } catch {
            return
          }
          if (!msg || typeof msg !== 'object' || !('type' in msg)) return
          if (msg.type === 'signal') {
            if (data.length > 32768) return
          } else if (
            msg?.type !== (host ? 'frame' : 'input') ||
            (!host && data.length > 512)
          )
            return
          if (peer.bufferedAmount > 512 * 1024) return peer.terminate()
          peer.send(data, { binary: false })
        })
      })
    })
  })
  const waiting = new WeakSet<WebSocket>()
  const timer = setInterval(() => {
    attempts.clear()
    for (const room of rooms.values())
      if (Date.now() - room.created > 6 * 3600000) room.host.close(4001)
    for (const ws of sockets.clients) {
      if (waiting.has(ws)) {
        ws.terminate()
        continue
      }
      waiting.add(ws)
      ws.once('pong', () => waiting.delete(ws))
      ws.ping()
    }
  }, 20000)
  timer.unref()
  server.on('close', () => clearInterval(timer))
  return server
}

if (require.main === module) {
  const dir = join(__dirname, '../site')
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
  const server = createOnlineServer(html, loadAssets(dir))
  server.listen(
    Number(process.env.PORT || 8787),
    process.env.HOST || '127.0.0.1',
    () => {
      const address = server.address()
      if (address && typeof address !== 'string')
        console.log(`Bankshot listening on ${address.port}`)
    },
  )
}
