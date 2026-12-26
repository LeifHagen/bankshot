import { at } from '../at.ts'
import { chapterLength } from '../campaign/chapters.ts'
import type { createMenu } from '../client/menu.ts'
import { levelName, profile } from '../client/profile.ts'
import type { Runtime } from '../client/runtime.ts'
import { $, element } from '../render/surface.ts'
import { clamp, distance } from '../simulation/geometry.ts'
import type { Input, Tank } from '../simulation/model.ts'
import { trackLifetime } from '../simulation/rules.ts'
import {
  idleSendIntervalMs,
  maxBufferedBytes,
  maxDirectBytes,
  partnerTimeoutMs,
  playingSendIntervalMs,
  probeIntervalMs,
  probeTimeoutMs,
  protocolVersion,
} from './constants.ts'
import { interpolate, rememberMotion } from './motion.ts'
import { createOnline, onlineSite } from './online.ts'
import {
  type Command,
  type Frame,
  type Outbound,
  packFrame,
  parseControl,
  parseGameplay,
  type Probe,
  readMessage,
} from './protocol.ts'
import type { Metrics, Session } from './session.ts'
export function createNetwork(
  runtime: Runtime,
  menu: ReturnType<typeof createMenu>,
  treadSound: (distance: number) => void,
) {
  const {
    chapterMenu,
    stageMenu,
    releaseFire,
    keys,
    change,
    load,
    pause,
    emit,
  } = runtime
  const { page, unlocked, home, recordClear } = menu
  const connection: Session = {
    role: '',
    online: false,
    peer: null,
    channel: null,
    serial: 0,
    received: 0,
    paired: false,
    socket: null,
    round: 0,
    remote: null,
    events: [],
    lastSend: 0,
    lastHeard: 0,
    active: false,
    links: [],
    compact: false,
    metrics: freshMetrics(),
  }
  function isGuest() {
    return connection.role === 'join'
  }
  const { fallback, closePeer, startPeer, acceptSignal, initOnline } =
    createOnline({
      connection,
      connectRoom,
      showRoom,
      roomStatus,
      networkTip,
      isGuest,
      receiveGameplay,
    })
  function freshMetrics(): Metrics {
    return {
      next: 0,
      probe: null,
      echo: null,
      receivedAt: 0,
      rtt: null,
      jitter: null,
      last: null,
    }
  }

  function connectionName() {
    return !connection.paired
      ? 'Disconnected'
      : !connection.online
        ? 'Wi-Fi'
        : connection.channel?.readyState === 'open'
          ? 'Direct'
          : 'Relay'
  }
  function sampleNetwork(packet: Probe, now: number) {
    const m = connection.metrics
    if (packet.probe !== undefined && Number.isFinite(packet.probe)) {
      m.echo = packet.probe
      m.receivedAt = now
    }
    if (
      m.probe === null ||
      packet.echo !== m.probe ||
      packet.wait === undefined ||
      !Number.isFinite(packet.wait)
    )
      return
    const rtt = Math.max(0, now - m.probe - Math.max(0, packet.wait))
    m.probe = null
    m.rtt = m.rtt === null ? rtt : m.rtt * 0.8 + rtt * 0.2
    if (m.last !== null) {
      const diff = Math.abs(rtt - m.last)
      m.jitter = m.jitter === null ? diff : m.jitter * 0.8 + diff * 0.2
    }
    m.last = rtt
  }
  function sendPacket(packet: Outbound) {
    const ws = connection.socket
    if (
      !connection.paired ||
      ws?.readyState !== WebSocket.OPEN ||
      ws.bufferedAmount > maxBufferedBytes
    )
      return false
    const now = performance.now(),
      m = connection.metrics
    if (now >= m.next && (m.probe === null || now - m.probe > probeTimeoutMs)) {
      m.next = now + probeIntervalMs
      packet.probe = m.probe = now
    }
    if (m.echo !== null) {
      packet.echo = m.echo
      packet.wait = now - m.receivedAt
      m.echo = null
    }
    const wire =
      packet.type === 'frame' && connection.compact ? packFrame(packet) : packet
    const data = JSON.stringify({
      ...wire,
      v: protocolVersion,
      seq: ++connection.serial,
    })
    if (
      connection.channel?.readyState === 'open' &&
      data.length < maxDirectBytes
    ) {
      if (connection.channel.bufferedAmount > maxBufferedBytes) return false
      try {
        connection.channel.send(data)
        return true
      } catch {
        fallback(connection.peer)
      }
    }
    ws.send(data)
    return true
  }
  function receiveGameplay(raw: unknown) {
    if (!connection.paired) return
    const packet = parseGameplay(raw, isGuest())
    if (!packet || packet.seq <= connection.received) return
    if (packet.type === 'input') {
      if (!connection.active || packet.round !== connection.round) return
      receiveInput(packet)
    } else {
      if (
        connection.active &&
        (packet.round < connection.round ||
          (packet.round === connection.round &&
            packet.index !== runtime.game.index))
      )
        return
      receiveFrame(packet)
    }
    sampleNetwork(packet, performance.now())
    connection.received = packet.seq
  }
  function roomStatus(text: string) {
    $('#roomStatus').textContent = text
    element('#launch', HTMLButtonElement).disabled = !connection.paired
  }
  function showRoom() {
    page('room')
    element('#launch', HTMLButtonElement).hidden = connection.role !== 'host'
    $('#invite').hidden = connection.role !== 'host'
    $('#joinRoom').hidden = true
    $('#onlineInvite').hidden = true
    $('#links').replaceChildren()
    $('#roomTitle').textContent = isGuest()
      ? 'P2 · White tank'
      : connection.online
        ? 'Host Game · P1 Blue'
        : 'Wi-Fi co-op'
    $('#manualHost').hidden = !!connection.role || location.protocol !== 'file:'
    $('#connect').hidden = true
    element('#roomLevel', HTMLSelectElement).replaceChildren()
    if (connection.role === 'host') {
      for (let i = 0; i <= unlocked(); i++)
        element('#roomLevel', HTMLSelectElement).add(
          new Option(
            `${Math.floor(i / chapterLength) + 1} · ${(i % chapterLength) + 1} — ${levelName(i)}`,
            String(i),
          ),
        )
      element('#roomLevel', HTMLSelectElement).value = String(unlocked())
    }
    roomStatus(
      !connection.role
        ? 'Extract Bankshot-WiFi.zip and run node lan/host.cjs from the extracted folder. Paste the private host link here if needed. Share only the guest link with P2.'
        : connection.paired
          ? isGuest()
            ? 'Connected. Waiting for the host to start.'
            : 'White tank connected. Pick a level to start.'
          : 'Waiting for the other tank…',
    )
  }
  function leaveRoom() {
    closePeer()
    const socket = connection.socket
    connection.socket = null
    socket?.close()
    connection.role = ''
    connection.paired = false
    connection.active = false
    connection.remote = null
    connection.events = []
    chapterMenu.disabled = stageMenu.disabled = false
    $('#home').textContent = 'Home'
    if (location.hash)
      history.replaceState(null, '', location.href.split('#')[0])
    home()
  }
  function disconnected(reason: string) {
    closePeer()
    connection.paired = false
    connection.remote = null
    releaseFire()
    keys.clear()
    if (connection.active) {
      if (runtime.state === 'playing') change('paused')
      if (isGuest()) connection.round = -1
      $('#tip').textContent = reason
    } else roomStatus(reason)
  }
  function connectRoom(role: 'host' | 'join', url: string, key: string) {
    profile.coop = true
    connection.role = role
    showRoom()
    roomStatus('Connecting…')
    const socket = new WebSocket(url)
    connection.socket = socket
    socket.onopen = () => socket.send(key)
    socket.onclose = (e) => {
      if (connection.socket !== socket) return
      disconnected(
        e.code === 4002
          ? 'That tank is already connected. Close its old tab, then reload.'
          : e.code === 4001
            ? 'Expired invite. Ask the host for a new link.'
            : connection.online
              ? e.code === 4003
                ? 'Host closed the room. Leave to join another game.'
                : 'Connection lost. Leave and try again.'
              : 'Connection lost. Check the host helper and reload this page.',
      )
    }
    socket.onmessage = (e) => {
      if (connection.socket !== socket) return
      const raw = readMessage(e.data)
      if (!raw || typeof raw !== 'object' || !('type' in raw)) return
      if (raw.type === 'input' || raw.type === 'frame')
        return receiveGameplay(raw)
      const packet = parseControl(raw)
      if (!packet) return
      if (packet.type === 'welcome') {
        if (connection.online && !packet.code) return
        if (connection.online && !isGuest()) {
          $('#onlineInvite').hidden = false
          $('#roomCode').textContent = packet.code ?? ''
          $('#copyInvite').textContent = 'Copy link'
        }
        connection.links = connection.online
          ? isGuest()
            ? []
            : [`${location.origin}/#room=${packet.code}`]
          : (packet.links ?? [])
        $('#links').replaceChildren(
          ...connection.links.map((link) => {
            const field = document.createElement('input')
            field.readOnly = true
            field.value = link
            field.onclick = () => field.select()
            field.setAttribute('aria-label', 'Guest link')
            return field
          }),
        )
        roomStatus(
          isGuest()
            ? 'Waiting for the host…'
            : connection.online
              ? 'Share this code or link with a trusted player. Direct play shares your network address.'
              : 'Share the guest link with one player on your Wi-Fi.',
        )
      } else if (packet.type === 'paired') {
        connection.paired = true
        connection.received = connection.serial = 0
        connection.compact = false
        connection.metrics = freshMetrics()
        if (connection.online) void startPeer()
        connection.lastSend = 0
        connection.lastHeard = performance.now()
        roomStatus(
          isGuest()
            ? 'Connected. Waiting for the host to start.'
            : 'White tank connected. Pick a level to start.',
        )
        if (connection.active) networkTip()
      } else if (packet.type === 'left')
        disconnected(
          isGuest()
            ? 'Host left. Waiting for the host to return.'
            : 'Partner left. Reopen the guest link to reconnect.',
        )
      else if (
        packet.type === 'signal' &&
        connection.online &&
        connection.paired
      )
        void acceptSignal(packet)
    }
  }
  function initNetwork() {
    $('#wifi').onclick = showRoom
    $('#exitRoom').onclick = leaveRoom
    element('#launch', HTMLButtonElement).onclick = () => {
      if (connection.paired) {
        connection.active = true
        load(Number(element('#roomLevel', HTMLSelectElement).value))
      }
    }
    connection.online = onlineSite
    if (onlineSite) {
      initOnline()
      return
    }
    const hostPattern = /#host=(\d{1,5}):([a-f0-9]{48})$/
    $('#manualHost').onsubmit = (e) => {
      e.preventDefault()
      const field = element('#hostLink', HTMLInputElement),
        match = hostPattern.exec(field.value.trim())
      if (!match || Number(match[1]) > 65535 || !Number(match[1])) {
        roomStatus('Paste the private file:/// link, not the guest link.')
        return
      }
      field.value = ''
      connectRoom('host', `ws://127.0.0.1:${match[1]}/host`, at(match, 2))
    }
    const host = hostPattern.exec(location.hash)
    const guest = /^#join=([a-f0-9]{32})$/.exec(location.hash)
    if (host && Number(host[1]) <= 65535 && location.protocol === 'file:')
      connectRoom('host', `ws://127.0.0.1:${host[1]}/host`, at(host, 2))
    if (guest && location.protocol === 'http:') {
      connection.role = 'join'
      showRoom()
      roomStatus(
        'Join the blue tank on this Wi-Fi? The host chooses levels and difficulty.',
      )
      $('#connect').hidden = false
      $('#connect').onclick = () =>
        connectRoom('join', `ws://${location.host}/join`, at(guest, 1))
    }
  }
  function networkTip() {
    const slot = Number(isGuest())
    $('#tip').textContent =
      `${connectionName()} · ${slot ? 'P2 White' : 'P1 Blue'} · ` +
      (!at(runtime.game.players, slot).alive
        ? 'Tank down — watching your partner.'
        : !at(runtime.game.players, 1 - slot).alive
          ? 'Partner down — finish the arena solo.'
          : (runtime.game.mission?.brief ?? ''))
  }
  function receiveInput(packet: Command) {
    if (!connection.active || packet.round !== connection.round) return
    if (![packet.dx, packet.dy, packet.x, packet.y].every(Number.isFinite))
      return
    connection.lastHeard = performance.now()
    connection.compact = packet.compact === 1
    if (packet.pause && runtime.state === 'playing') {
      pause()
      return
    }
    if (runtime.state !== 'playing' && runtime.state !== 'ready') return
    connection.remote = {
      stamp: packet.stamp ?? null,
      dx: clamp(packet.dx, -1, 1),
      dy: clamp(packet.dy, -1, 1),
      x: clamp(packet.x, -100, runtime.game.width + 100),
      y: clamp(packet.y, -100, runtime.game.height + 100),
      fire: packet.fire === true || !!connection.remote?.fire,
      mine: packet.mine === true || !!connection.remote?.mine,
    }
    if (
      runtime.state === 'ready' &&
      (connection.remote.dx ||
        connection.remote.dy ||
        connection.remote.fire ||
        connection.remote.mine)
    )
      change('playing')
  }
  function guestInput(requestPause = false, now = performance.now()) {
    const sent = sendPacket({
      type: 'input',
      compact: 1,
      round: connection.round,
      stamp: now,
      ...runtime.input,
      fire: runtime.held || runtime.input.fire,
      pause: requestPause,
    })
    if (sent) {
      runtime.input.mine = runtime.input.fire = false
      connection.lastSend = now
    }
  }
  function hostInputs(): [Input, Input | null] {
    const second = connection.remote
    if (second?.mine || second?.fire)
      connection.remote = { ...second, mine: false, fire: false }
    return [runtime.input, second]
  }
  function hostFrame(now: number) {
    if (
      runtime.state === 'menu' ||
      !connection.active ||
      !connection.paired ||
      isGuest()
    )
      return
    if (
      runtime.state === 'playing' &&
      now - connection.lastHeard > partnerTimeoutMs
    ) {
      connection.remote = null
      pause()
    }
    if (
      now - connection.lastSend <
        (runtime.state === 'playing'
          ? playingSendIntervalMs
          : idleSendIntervalMs) &&
      runtime.state === connection.sentState
    )
      return
    const owned = <T extends { owner: Tank }>(items: T[]) =>
      items.map(({ owner, ...item }) => ({
        ...item,
        owner: runtime.game.tanks.indexOf(owner),
      }))
    const packet: Omit<Frame, 'seq'> = {
      type: 'frame',
      round: connection.round,
      stamp: connection.remote?.stamp,
      state: runtime.state,
      index: runtime.game.index,
      time: runtime.game.time,
      walls: runtime.game.walls,
      zones: runtime.game.zones,
      tanks: connection.compact
        ? runtime.game.tanks
        : runtime.game.tanks.map(
            ({ focus, target, plan, mark, waypoint, ...tank }) => tank,
          ),
      shots: owned(runtime.game.shots),
      mines: owned(runtime.game.mines),
      events: connection.events,
    }
    if (sendPacket(packet)) {
      connection.sentState = runtime.state
      connection.lastSend = now
      connection.events = []
    }
  }
  function guestView(now: number) {
    return interpolate(runtime.game, runtime.input, runtime.state, now)
  }
  function receiveFrame(packet: Frame) {
    if (!connection.active || connection.round !== packet.round) {
      connection.active = true
      connection.round = packet.round
      load(packet.index)
    }
    const shots = packet.shots.map((shell) => ({
      ...shell,
      owner: at(runtime.game.tanks, shell.owner),
      armed: false,
      travel: 0,
      nextEmber: 40,
    }))
    rememberMotion(
      runtime.game,
      runtime.state,
      packet,
      shots,
      performance.now(),
    )
    const previous = runtime.game.time
    runtime.game.time = packet.time
    runtime.game.walls = packet.walls
    runtime.game.zones = packet.zones
    for (let i = 0; i < runtime.game.tanks.length; i++) {
      const tank = at(runtime.game.tanks, i),
        next = at(packet.tanks, i),
        travel = distance(tank, next)
      if (travel > 0 && travel < 40) {
        if (i === 1) treadSound(travel)
        if (next.tread < tank.tread || travel >= 8)
          runtime.game.tracks.push({
            x: next.x,
            y: next.y,
            angle: next.angle,
            time: runtime.game.time,
          })
      }
      Object.assign(tank, next)
    }
    if (previous !== runtime.game.time)
      runtime.game.tracks = runtime.game.tracks.filter(
        (m) => runtime.game.time - m.time < trackLifetime,
      )
    runtime.game.shots = shots
    runtime.game.mines = packet.mines.map((m) => ({
      ...m,
      flight: m.flight ?? 0,
      fromX: m.fromX ?? m.x,
      fromY: m.fromY ?? m.y,
      owner: at(runtime.game.tanks, m.owner),
      arm: 0,
    }))
    for (const [kind, x, y, color] of packet.events) emit(kind, x, y, color)
    if (runtime.state !== packet.state) {
      change(packet.state)
      if (runtime.state === 'won') recordClear(runtime.game.index)
    }
    if (
      !runtime.game.lossShown &&
      !runtime.game.players.every((tank) => tank.alive)
    ) {
      networkTip()
      runtime.game.lossShown = true
    }
  }

  return {
    connection,
    isGuest,
    connectionName,
    sampleNetwork,
    receiveGameplay,
    leaveRoom,
    initNetwork,
    networkTip,
    receiveInput,
    guestInput,
    hostInputs,
    hostFrame,
    guestView,
    receiveFrame,
  }
}
