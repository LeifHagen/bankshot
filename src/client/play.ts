import { at } from '../at.ts'
import { chapterLength, chapters, duoMaps, maps } from '../campaign/index.ts'
import { createNetwork } from '../multiplayer/network.ts'
import { white } from '../render/palette.ts'
import { $, canvas, element, projection, resize } from '../render/surface.ts'
import type { Particle, State } from '../render/types.ts'
import { draw, invalidateScenery } from '../render/view.ts'
import { arena } from '../simulation/arena.ts'
import { clamp } from '../simulation/geometry.ts'
import type { Emit } from '../simulation/model.ts'
import { simulationStep } from '../simulation/rules.ts'
import { tick } from '../simulation/tick.ts'
import { unitLabel, units } from '../simulation/units.ts'
import { previewInputs } from '../simulation/wingman.ts'
import { createMenu } from './menu.ts'
import { createMusic } from './music.ts'
import { campaignSize, discover, levelName, profile, store } from './profile.ts'
import type { Game, Runtime } from './runtime.ts'
import { tracks } from './tracks.ts'
let world: Game,
  state: State,
  particles: Particle[] = [],
  audio: AudioContext | undefined,
  muted = false
const keys = new Set<string>(),
  input = { x: 600, y: 275, dx: 0, dy: 0, fire: false, mine: false }
function unlock() {
  if (window.AudioContext && !muted) {
    audio ??= new AudioContext()
    if (audio.state === 'suspended') void audio.resume()
  }
}
function tone(
  start: number,
  end: number,
  duration: number,
  volume: number,
  wave: OscillatorType = 'sine',
  delay = 0,
  level = profile.effects,
) {
  if (!audio || muted || !level) return
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    now = audio.currentTime + delay
  osc.type = wave
  osc.frequency.setValueAtTime(start, now)
  osc.frequency.exponentialRampToValueAtTime(end, now + duration)
  gain.gain.setValueAtTime((volume * level) / 100, now)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  osc.connect(gain).connect(audio.destination)
  osc.start(now)
  osc.stop(now + duration)
}
function emit(...[kind, x, y, color]: Parameters<Emit>) {
  if (
    connection.active &&
    !isGuest() &&
    connection.paired &&
    connection.events.length < 64
  )
    connection.events.push([kind, x, y, color])
  const boom = kind === 'boom' || kind === 'eruption'
  if (kind === 'hit') tone(510, 125, 0.14, 0.16, 'triangle')
  else if (kind === 'lob') tone(225, 790, 0.38, 0.09, 'triangle')
  else if (boom) {
    tone(155, 23, 0.55, 0.35, 'triangle')
    tone(95, 31, 0.34, 0.09, 'sawtooth')
    if (kind === 'eruption') return
  } else if (kind === 'ping') {
    tone(1350, 810, 0.16, 0.08)
    tone(2080, 1900, 0.09, 0.04)
  } else tone(320, 55, 0.19, 0.17, 'triangle')
  for (let i = 0; i < (boom ? 36 : 7); i++) {
    const a = Math.random() * Math.PI * 2,
      v = Math.random() * (boom ? 205 : 95)
    particles.push({
      x,
      y,
      dx: v * Math.cos(a),
      dy: v * Math.sin(a),
      size: boom ? 21 : 17,
      life: Math.random() * (boom ? 0.54 : 0.19),
      color: i % 3 ? color : white,
    })
  }
}
function change(next: State) {
  if (
    state === 'ready' &&
    next === 'playing' &&
    discover(
      profile,
      world.tanks.map((tank) => tank.id),
    )
  )
    store()
  if (!(isGuest() && state === 'ready' && next === 'playing')) keys.clear()
  state = next
  if (next === 'menu') stats.hidden = true
  canvas.toggleAttribute('data-aiming', next === 'ready' || next === 'playing')
  input.fire = input.mine = false
  element('#bars', SVGElement).setAttribute(
    'd',
    state === 'paused' ? 'M5 3l16 9-16 9z' : 'M5 4h5v16H5zM14 4h5v16h-5z',
  )
  $('#pause').setAttribute(
    'aria-label',
    state === 'paused' ? 'Resume' : 'Pause',
  )
}
const chapterMenu = element('#chapter', HTMLSelectElement),
  stageMenu = element('#stage', HTMLSelectElement)
chapters.forEach(({ name }, i) =>
  chapterMenu.add(new Option(`Chapter ${i + 1} · ${name}`, String(i))),
)
for (let i = 0; i < chapterLength; i++)
  stageMenu.add(
    new Option(
      `Level ${i + 1}` +
        (i === chapterLength - 1
          ? ' · Boss'
          : i === chapterLength - 2
            ? ' · Challenge'
            : ''),
      String(i),
    ),
  )
let lastCount: number | null | undefined
function encounterHud() {
  const value = world.boss
    ? world.boss.hp
    : world.challenge
      ? world.tanks.filter((tank) => tank.id && tank.alive).length
      : null
  if (value === lastCount) return
  lastCount = value
  if (world.boss) {
    element('#health', HTMLProgressElement).max = world.boss.maxHp
    element('#health', HTMLProgressElement).value = world.boss.hp
  }
  $('#count').textContent = world.boss
    ? `${value} / ${world.boss.maxHp}`
    : world.challenge
      ? `${value} remaining`
      : ''
}
chapterMenu.onchange = () => {
  load(Number(chapterMenu.value) * chapterLength)
  chapterMenu.blur()
}
stageMenu.onchange = () => {
  load(world.chapter * chapterLength + Number(stageMenu.value))
  stageMenu.blur()
}
function sizeArena() {
  const width = world.width + 40,
    height = world.height + 45
  const scale =
    connection.active && isGuest()
      ? clamp((canvas.clientWidth * devicePixelRatio * 1.15) / width, 1, 1.5)
      : 2
  if (!resize(width, height, scale)) return
  invalidateScenery()
}
window.addEventListener('resize', () => {
  if (connection.active && isGuest()) sizeArena()
})
function load(index: number) {
  if (
    index >
      (connection.active && isGuest() ? duoMaps.length - 1 : unlocked()) ||
    index < 0 ||
    !Number.isInteger(index)
  )
    return
  if (connection.active && !isGuest()) {
    connection.round++
    connection.remote = null
    connection.lastSend = 0
    connection.events = []
    connection.lastHeard = performance.now()
  }
  document.body.classList.remove('menu')
  $('#lobby').hidden = true
  const previous = world?.chapter
  world = arena(index, profile.difficulty, profile.coop)
  syncLocks()
  const chapter = at(chapters, world.chapter),
    stage = index % chapterLength
  sizeArena()
  if (previous !== world.chapter) {
    soundtrack.src = tracks[chapter.track]
    document.body.dataset.zone = String(world.chapter)
  }
  const shortcut = [
    'The Switchback',
    'Hedge Maze',
    'Stone Serpent',
    'Furnace Doors',
  ].includes(levelName(index))
  $('#tip').textContent = world.mission
    ? `2P · CPU wingman — ${world.mission.brief}`
    : world.boss
      ? units[world.boss.id].counter
      : shortcut
        ? 'Mine the orange gates to cut across the switchbacks.'
        : chapter.tip
  if (connection.active) {
    chapterMenu.disabled = stageMenu.disabled = isGuest()
    $('#home').textContent = 'Leave'
    networkTip()
  }
  element('#health', HTMLProgressElement).hidden = !world.boss
  lastCount = undefined
  encounterHud()
  held = false
  chapterMenu.value = String(world.chapter)
  stageMenu.value = String(stage)
  particles = []
  change('ready')
  const name = levelName(index)
  const id = at(world.tanks, world.players.length).id
  const fresh = world.mission
    ? !duoMaps.slice(0, index).some((m) => m.enemies.some((e) => e[0] === id))
    : !maps.slice(0, index).some((map) => map[2].some((e) => e[0] === id))
  $('.level').textContent =
    `${world.mission ? '2P · ' : ''}LEVEL ${String(stage + 1).padStart(2, '0')} / ${chapterLength}`
  $('h2').textContent = name
  $('small').textContent = world.boss
    ? 'BOSS'
    : world.challenge
      ? 'CHALLENGE'
      : fresh
        ? 'NEW FOE'
        : 'IN PLAY'
  $('i').hidden = world.challenge
  $('i').style.background = units[id].color
  $('#intel').textContent = world.challenge ? '' : unitLabel(id)
  world.discovery = fresh
  if (fresh) {
    tone(265, 480, 0.17, 0.1)
    tone(450 + id * 80, 450 + id * 80, 0.32, 0.1, 'triangle', 0.12)
  }
}
function pause() {
  if (connection.active) {
    if (!connection.paired) return
    if (isGuest()) {
      if (state === 'playing') guestInput(true)
      return
    }
    connection.remote = null
    connection.lastHeard = performance.now()
    held = false
  }
  if (state === 'playing' || state === 'paused')
    change(state === 'playing' ? 'paused' : 'playing')
}
function mute() {
  muted = !muted
  $('#sound').setAttribute('aria-label', muted ? 'Enable sound' : 'Mute sound')
  element('#waves', SVGElement).setAttribute(
    'd',
    muted ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8M19 5q7 7 0 14',
  )
  if (!muted) unlock()
}
$('#sound').onclick = mute
$('#pause').onclick = pause
function aim(e: PointerEvent) {
  const b = canvas.getBoundingClientRect()
  const point = projection.inverse().transformPoint({
    x: ((e.clientX - b.left) * canvas.width) / b.width,
    y: ((e.clientY - b.top) * canvas.height) / b.height,
  })
  input.x = point.x
  input.y = point.y + 9
}
canvas.onpointermove = aim
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return
  unlock()
  aim(e)
  if (state === 'menu') return
  if (connection.active && !connection.paired) return
  if (isGuest()) {
    if (state === 'playing' || state === 'ready') {
      held = true
      input.fire = true
      guestInput()
    }
    return
  }
  if (state === 'lost') load(world.index)
  else if (state === 'won') {
    if (world.index === campaignSize() - 1)
      connection.active ? leaveRoom() : home()
    else load(world.index + 1)
  } else if (state === 'paused') pause()
  else {
    if (state === 'ready') change('playing')
    input.fire = true
    held = true
  }
}
let held = false
window.onpointerup = window.onpointercancel = () => {
  held = false
}
window.onblur = () => {
  held = false
  keys.clear()
  input.fire = input.mine = false
  if (state === 'playing') pause()
}
window.onkeydown = (e) => {
  if (state === 'menu') {
    unlock()
    if (e.key === 'Escape') connection.role ? leaveRoom() : page('front')
    return
  }
  if (e.target instanceof HTMLSelectElement) return
  const k = e.key.toLowerCase()
  if (k === ' ') e.preventDefault()
  if (e.repeat) return
  unlock()
  if (k === 'escape') pause()
  if (k === 'm') mute()
  if (k === 'p') {
    stats.hidden = !stats.hidden
    statsStart = performance.now()
    framesDrawn = 0
    stats.textContent = 'Measuring…'
  }
  if (connection.active && !connection.paired) return
  if (k === 'r' && !isGuest()) load(world.index)
  if (['w', 'a', 's', 'd', ' '].includes(k)) {
    if (state === 'ready' && !isGuest()) change('playing')
    if (state !== 'playing' && state !== 'ready') return
    keys.add(k)
    if (k === ' ') input.mine = true
  }
}
window.onkeyup = (e) => keys.delete(e.key.toLowerCase())
const stats = $('#performanceStats')
let statsStart = 0,
  framesDrawn = 0
function refreshStats(now: number) {
  framesDrawn++
  const elapsed = now - statsStart
  if (elapsed < 500) return
  const fps = Math.round((framesDrawn * 1000) / elapsed)
  const ms = (value: number | null) =>
    value === null ? '—' : `${Math.round(value)} ms`
  const lines = [`${fps} FPS`]
  if (connection.active) {
    lines.push(connectionName())
    if (connection.paired)
      lines.push(
        `Ping ${ms(connection.metrics.rtt)}`,
        `Jitter ${ms(connection.metrics.jitter)}`,
      )
  }
  stats.textContent = lines.join(' · ')
  statsStart = now
  framesDrawn = 0
}
let prev = performance.now(),
  remaining = 0
function frame(now: number) {
  const dt = Math.min(0.05, (now - prev) / 1000)
  prev = now
  if (state === 'menu') {
    hero(now)
    score()
    requestAnimationFrame(frame)
    return
  }
  input.dx = Number(keys.has('d')) - Number(keys.has('a'))
  input.dy = Number(keys.has('s')) - Number(keys.has('w'))
  if (isGuest()) {
    const whiteTank = at(world.players, 1)
    if (state === 'ready' || state === 'playing')
      whiteTank.aim = Math.atan2(input.y - whiteTank.y, input.x - whiteTank.x)
    if (now - connection.lastSend >= 16) guestInput(false, now)
  } else if (state === 'ready')
    world.player.aim = Math.atan2(
      input.y - world.player.y,
      input.x - world.player.x,
    )
  if (state === 'playing' && !isGuest()) {
    remaining += dt
    while (remaining >= simulationStep) {
      const active =
        connection.active || world.player.alive
          ? world.player
          : at(world.players, 1)
      const { x, y } = active
      const [first, second] = connection.active
        ? hostInputs()
        : previewInputs(world, input)
      const result = tick(world, first, simulationStep, emit, second)
      treadSound(Math.hypot(active.x - x, active.y - y))
      if (connection.active) {
        if (!world.players.every((tank) => tank.alive) && !world.lossShown) {
          networkTip()
          world.lossShown = true
        }
      } else if (world.mission && !active.alive && result === 'playing')
        $('#tip').textContent = 'P1 down · You now control the white tank.'
      if (
        world.mission &&
        !connection.active &&
        !at(world.players, 1).alive &&
        world.player.alive &&
        world.wingmanLost !== true
      ) {
        world.wingmanLost = true
        $('#tip').textContent = 'Wingman down · Finish the arena solo.'
      }
      input.fire = held
      input.mine = false
      remaining -= simulationStep
      if (result !== 'playing') {
        held = false
        change(result)
        remaining = 0
        if (result === 'won') {
          recordClear(world.index)
          tone(440, 660, 0.28, 0.1, 'triangle', 0.16)
          tone(880, 880, 0.45, 0.1, 'triangle', 0.34)
        }
        break
      }
    }
  } else if (!isGuest() || (state !== 'playing' && state !== 'ready'))
    held = false
  hostFrame(now)
  if (!stats.hidden) refreshStats(now)
  if (state !== 'paused') {
    for (const f of particles) {
      f.x += f.dx * dt
      f.y += f.dy * dt
      f.life -= dt
    }
    particles = particles.filter((f) => f.life > 0)
  }
  if (world.boss || world.challenge) encounterHud()
  score()
  const guest = isGuest()
  draw(
    guest ? guestView(now) : world,
    state,
    particles,
    world,
    connection.active,
    guest,
    campaignSize(),
  )
  requestAnimationFrame(frame)
}
const runtime: Runtime = {
  get game() {
    return world
  },
  get audio() {
    return audio
  },
  get state() {
    return state
  },
  get held() {
    return held
  },
  get muted() {
    return muted
  },
  chapterMenu,
  stageMenu,
  keys,
  input,
  releaseFire,
  change,
  load,
  pause,
  mute,
  emit,
  tone,
  unlock,
}
const music = createMusic(runtime)
const { score, soundtrack, treadSound } = music
const menu = createMenu(runtime, music, () =>
  connection.role ? leaveRoom() : home(),
)
const { unlocked, syncLocks, home, page, hero, recordClear, initMenu } = menu
const {
  connection,
  isGuest,
  networkTip,
  guestInput,
  leaveRoom,
  connectionName,
  hostInputs,
  hostFrame,
  guestView,
  initNetwork,
} = createNetwork(runtime, menu, treadSound)
initMenu()
initNetwork()
requestAnimationFrame(frame)

function releaseFire() {
  held = false
}
