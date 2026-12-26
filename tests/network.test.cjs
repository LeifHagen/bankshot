const test = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { bundle } = require('./modules.cjs')
const vm = require('node:vm')
const WebSocket = require('ws')
const { createRoom } = require('../dist/server/host.cjs')

async function next(ws) {
  return JSON.parse((await once(ws, 'message'))[0].toString())
}
test(
  'one host and one guest exchange role-specific packets and a guest can rejoin',
  { timeout: 4000 },
  async (t) => {
    const room = createRoom('offline payload', ['127.0.0.1'])
    const server = room.server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const url = new URL(room.links()[0])
    const clients = []
    t.after(() => {
      for (const ws of clients) ws.terminate()
      server.close()
    })
    assert.equal(await (await fetch(url)).text(), 'offline payload')
    assert.equal((await fetch(url.origin + '/host.cjs')).status, 404)
    async function connect(role, key) {
      const ws = new WebSocket(`ws://${url.host}/${role}`, {
        origin: role === 'host' ? 'null' : url.origin,
      })
      clients.push(ws)
      await once(ws, 'open')
      ws.send(key)
      return ws
    }
    const host = await connect('host', room.hostKey)
    assert.deepEqual((await next(host)).links, room.links())
    const guestKey = url.hash.slice(6)
    const wrong = await connect('join', 'expired')
    assert.equal((await once(wrong, 'close'))[0], 4001)
    const ready = next(host)
    const guest = await connect('join', guestKey)
    assert.equal((await ready).type, 'paired')
    const extra = await connect('join', guestKey)
    assert.equal((await once(extra, 'close'))[0], 4002)
    const movement = next(host)
    guest.send(JSON.stringify({ type: 'frame', state: 'won' }))
    guest.send(JSON.stringify({ type: 'input', dx: 1 }))
    assert.deepEqual(await movement, { type: 'input', dx: 1 })
    const snapshot = next(guest)
    host.send(JSON.stringify({ type: 'frame', time: 4 }))
    assert.deepEqual(await snapshot, { type: 'frame', time: 4 })
    const left = next(host)
    guest.close()
    assert.equal((await left).type, 'left')
    const again = next(host)
    await connect('join', guestKey)
    assert.equal((await again).type, 'paired')
  },
)
const code = bundle(
  `
    export * from './src/multiplayer/network.ts'
    export * from './src/simulation/arena.ts'
    export * from './src/simulation/tick.ts'
  `,
  ['../client/*', '../render/*', './online.ts'],
)
function session(role) {
  const sandbox = {
    createOnline: () => ({}),
    WebSocket,
    performance,
    change(next) {
      sandbox.state = next
    },
    treadSound() {},
    emit() {},
    $: () => ({}),
    input: {},
    state: 'playing',
  }
  sandbox.require = () => sandbox
  const api = vm.runInNewContext(code, sandbox)
  const network = api.createNetwork(sandbox, sandbox, sandbox.treadSound)
  Object.assign(network.connection, {
    role,
    active: true,
    paired: true,
    lastHeard: performance.now(),
    round: 1,
  })
  return Object.assign(sandbox, api, network)
}
test('P2 inputs are bounded, expire across retries, and consume mine presses only once', () => {
  const host = session('host')
  host.game = host.arena(0, 1, true)
  const cmd = { x: 300, y: 120, dx: 10, dy: -10, round: 0, mine: true }
  host.receiveInput(cmd)
  assert.equal(host.connection.remote, null)
  host.receiveInput({ ...cmd, round: 1, x: null })
  assert.equal(host.connection.remote, null)
  host.receiveInput({ ...cmd, round: 1 })
  host.receiveInput({ ...cmd, round: 1, mine: false })
  const [blue, white] = host.hostInputs()
  assert.equal(blue, host.input)
  assert.equal(white.dx, 1)
  assert.equal(white.dy, -1)
  assert.equal(white.mine, true)
  assert(!host.hostInputs()[1].mine)
})
test('invalid input and replayed sequence numbers do not overwrite fresh controls', () => {
  const host = session('host')
  host.game = host.arena(0, 1, true)
  const input = {
    type: 'input',
    seq: 2,
    round: 1,
    x: 10,
    y: 20,
    dx: 1,
    dy: 0,
    fire: false,
    mine: false,
  }
  for (const bad of [
    { v: 2 },
    { seq: 1.5 },
    { round: 2 },
    { mine: 'false' },
    { x: Infinity },
    { type: 'frame' },
  ])
    host.receiveGameplay({ ...input, ...bad })
  assert.equal(host.connection.received, 0)
  assert.equal(host.connection.remote, null)
  host.receiveGameplay(input)
  assert.equal(host.connection.remote.dx, 1)
  host.receiveGameplay({ ...input, v: 1, dx: -1 })
  assert.equal(host.connection.remote.dx, 1)
  host.receiveGameplay({ ...input, v: 1, seq: 3, dx: -1 })
  assert.equal(host.connection.remote.dx, -1)
})
test('v1 compact rows retain legacy order and reject malformed frames before applying state', () => {
  const host = session('host'),
    guest = session('join')
  host.game = host.arena(0, 1, true)
  guest.game = guest.arena(0, 1, true)
  let packet
  host.connection.compact = true
  host.connection.socket = {
    readyState: 1,
    bufferedAmount: 0,
    send(text) {
      packet = JSON.parse(text)
    },
  }
  host.tick(
    host.game,
    { x: 400, y: 100, dx: 0, dy: 0, fire: true, mine: true },
    1 / 120,
    () => {},
  )
  host.hostFrame(performance.now() + 100)
  assert.equal(packet.v, 1)
  const keys =
    'x y angle aim alive hp flash recoil locked charging shield cool burst attack lanes destination mine ammo reload vx vy tread'.split(
      ' ',
    )
  assert.deepEqual(
    packet.tanks[0],
    keys.map((key) => host.game.player[key] ?? null),
  )
  for (const bad of [
    { v: 3 },
    { index: -1 },
    { state: 'menu' },
    { tanks: [] },
    { tanks: packet.tanks.map((row) => row.slice(1)) },
    { shots: [[1, -1, 0, 0, 0, 0, 1]] },
    { mines: [[999, 0, 0, null, null, null, 4]] },
    { walls: [[0, 0, 50, 1e30, false]] },
    { zones: [['blast', 0, 0, 1, 1, 1, null, null, null]] },
    { events: [['oops', 0, 0, 'red']] },
  ]) {
    guest.receiveGameplay({ ...packet, ...bad })
    assert.equal(guest.game.time, 0)
    assert.equal(guest.connection.received, 0)
  }
  delete packet.v
  guest.receiveGameplay(packet)
  assert.equal(guest.game.time, host.game.time)
  assert.equal(guest.game.shots[0].owner, guest.game.player)
})
function animationSession() {
  const guest = session('join')
  const arena = (guest.game = guest.arena(0, 1, true))
  guest.input = { x: 600, y: 425 }
  const send = (step, shots = [], state = 'playing') => {
    const time = step / 30
    guest.performance = { now: () => time * 1000 }
    const tanks = arena.tanks.map((t) => ({ ...t }))
    tanks[0].x = 125 + time * 90
    tanks[1].x = 125 + time * 120
    tanks[1].vx = 120
    guest.receiveFrame({
      round: 1,
      time,
      state,
      tanks,
      shots,
      mines: [],
      walls: arena.walls,
      zones: [],
      events: [],
    })
  }
  return { guest, arena, send }
}
test('30 network updates give 60 distinct guest poses without changing the simulation', () => {
  const { guest, arena, send } = animationSession()
  const blue = new Set(),
    white = new Set(),
    shells = new Set()
  for (let frame = 0; frame < 62; frame++) {
    if (frame % 2 === 0)
      send(frame / 2, [{ owner: 0, serial: 1, x: 100 + frame * 5, y: 200 }])
    if (frame < 2) continue
    const view = guest.guestView((frame * 1000) / 60)
    blue.add(view.player.x)
    white.add(view.players[1].x)
    shells.add(view.shots[0].x)
    assert.equal(view.players[1].aim, 0)
    assert.equal(arena.players[1].x, 125 + Math.floor(frame / 2) * 4)
    assert.equal(view.tanks[1], view.players[1])
  }
  assert.deepEqual([blue.size, white.size, shells.size], [60, 60, 60])
})
test('guest motion respects walls, expired shots, stalled packets and pause', () => {
  const { guest, arena, send } = animationSession()
  send(0, [
    { owner: 0, serial: 1, x: 100, y: 120 },
    { owner: 0, serial: 2, x: 340, y: 120 },
  ])
  send(1, [{ owner: 0, serial: 2, x: 350, y: 120 }])
  assert.equal(guest.guestView(50).shots[0].x, 345)
  assert.equal(guest.guestView(1000).players[1].x, 133)
  arena.walls.push({ x: 151, y: 400, width: 50, height: 50 })
  assert.equal(guest.guestView(55).players[1].x, 129)
  send(2, [], 'paused')
  assert.equal(guest.guestView(100), arena)
})
test('P2 changes direction locally through packet gaps, respects walls and stops on a long stall', () => {
  const { guest, arena, send } = animationSession()
  send(0)
  Object.assign(guest.input, { dx: 1, dy: 0 })
  const start = guest.guestView(0).players[1]
  const forward = guest.guestView(40).players[1]
  assert(forward.x > start.x + 7)
  guest.input.dx = -1
  const reversed = guest.guestView(80).players[1]
  assert(reversed.x < forward.x - 7)
  assert.equal(arena.players[1].x, 125)
  assert.equal(arena.tracks.length, 0)
  arena.walls.push({ x: 50, y: 400, width: 50, height: 50 })
  assert(guest.guestView(120).players[1].x >= 121)
  guest.input.dx = 1
  const limit = guest.guestView(160).players[1].x
  assert.equal(guest.guestView(1000).players[1].x, limit)
})
test('the host echoes P2 input time and the guest eases back to the authoritative position', () => {
  const host = session('host'),
    guest = session('join')
  host.game = host.arena(0, 1, true)
  guest.game = guest.arena(0, 1, true)
  let packet
  host.connection.socket = {
    readyState: 1,
    bufferedAmount: 0,
    send(data) {
      packet = JSON.parse(data)
    },
  }
  Object.assign(guest.input, { dx: 1, dy: 0, x: 400, y: 425 })
  host.receiveInput({ ...guest.input, round: 1, stamp: 10 })
  host.hostFrame(performance.now() + 100)
  assert.equal(packet.stamp, 10)
  guest.performance = { now: () => 20 }
  guest.receiveFrame(packet)
  guest.guestView(20)
  const ahead = guest.guestView(60).players[1].x
  guest.input.dx = 0
  guest.performance = { now: () => 70 }
  guest.receiveFrame({ ...packet, time: 0.05, stamp: 70 })
  const corrected = guest.guestView(75).players[1].x
  assert(corrected < ahead && corrected > 125)
  assert(guest.guestView(110).players[1].x < corrected)
})
test('remote tanks and shells continue briefly beyond the latest update', () => {
  const { guest, send } = animationSession()
  for (const i of [0, 1])
    send(i, [
      {
        owner: 0,
        serial: 1,
        x: 400 + 10 * i,
        y: 125,
        dx: 300,
        dy: 0,
        banks: 1,
      },
    ])
  const first = guest.guestView(70),
    second = guest.guestView(90)
  assert(second.player.x > first.player.x)
  assert(second.shots[0].x > first.shots[0].x)
  assert.equal(guest.guestView(200).shots[0].x, guest.guestView(500).shots[0].x)
})
test('mortar and eruption animations advance between updates without predicting impact', () => {
  const { guest, arena, send } = animationSession()
  send(0)
  arena.mines = [{ flight: 0.07 }]
  arena.zones = [
    { kind: 'blast', delay: 0.07 },
    { kind: 'blast', delay: 0, life: 0.7 },
  ]
  const a = guest.guestView(16),
    b = guest.guestView(32),
    late = guest.guestView(120)
  assert(a.mines[0].flight > b.mines[0].flight && late.mines[0].flight > 0)
  assert(a.zones[0].delay > b.zones[0].delay && late.zones[0].delay > 0)
  assert(a.zones[1].life > b.zones[1].life)
  assert.equal(arena.mines[0].flight, 0.07)
  assert.equal(arena.zones[0].delay, 0.07)
  assert.equal(arena.zones[1].life, 0.7)
  arena.mines[0].flight = 0
  arena.zones[0] = { kind: 'blast', delay: 0, life: 0.95 }
  const landed = guest.guestView(130)
  assert.equal(landed.mines[0].flight, 0)
  assert.equal(landed.zones[0].delay, 0)
})
test('ping subtracts peer processing time and reports variation between samples', () => {
  const guest = session('join'),
    m = guest.connection.metrics
  m.probe = 100
  guest.sampleNetwork({ echo: 100, wait: 15 }, 155)
  assert.equal(m.rtt, 40)
  m.probe = 600
  guest.sampleNetwork({ echo: 100, wait: 0 }, 610)
  assert.equal(m.probe, 600)
  guest.sampleNetwork({ echo: 600, wait: 5 }, 665)
  assert.equal(m.jitter, 20)
  assert.equal(m.rtt, 44)
})
for (const compact of [false, true])
  test(`${compact ? 'Compact' : 'Standard'} snapshots round-trip every arena including ownership, bosses, terrain and death`, () => {
    const host = session('host'),
      guest = session('join')
    let packet
    host.connection.socket = {
      readyState: 1,
      bufferedAmount: 0,
      send(data) {
        packet = JSON.parse(data)
      },
    }
    for (let i = 0; i < 60; i++) {
      const g = (host.game = host.arena(i, 1, true)),
        view = (guest.game = guest.arena(i, 1, true))
      g.players[0].alive = false
      const cmd = { x: 500, y: 200, dx: 1, dy: 0, fire: true, mine: true }
      host.tick(g, null, 1 / 120, () => {}, cmd)
      g.walls.pop()
      host.connection.compact = compact
      host.connection.lastSend = 0
      host.hostFrame(performance.now() + 100)
      assert.equal(packet.compact === 1, compact)
      guest.receiveGameplay(packet)
      assert.equal(guest.connection.received, packet.seq)
      assert.equal(view.time, g.time)
      for (const [i, t] of g.tanks.entries()) {
        for (const key of [
          'id',
          'slot',
          'x',
          'y',
          'angle',
          'aim',
          'hp',
          'alive',
          'ammo',
          'locked',
          'maxHp',
          'radius',
        ])
          assert.equal(view.tanks[i][key], t[key])
      }
      assert.equal(view.walls.length, g.walls.length)
      assert.equal(view.player.alive, false)
      assert.equal(view.players[1].x, g.players[1].x)
      assert.equal(view.mines[0].owner, view.players[1])
      assert.equal(view.shots[0].owner, view.players[1])
      if (g.boss) assert.equal(view.boss, view.tanks[2])
    }
  })
