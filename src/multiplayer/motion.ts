import { at } from '../at.ts'
import type { State } from '../render/types.ts'
import { canOccupy, move } from '../simulation/arena.ts'
import { clamp, distance, touches } from '../simulation/geometry.ts'
import type { Arena, Input, Point, Shell, Tank } from '../simulation/model.ts'
import { simulationStep } from '../simulation/rules.ts'
import { predictionLimitMs, snapshotInterval } from './constants.ts'
import type { Frame } from './protocol.ts'
import type { Motion } from './session.ts'
type World = Arena & { motion?: Motion | null }

export function rememberMotion(
  arena: World,
  state: State,
  packet: Frame,
  shots: Shell[],
  now: number,
) {
  if (
    packet.state !== 'playing' ||
    state !== 'playing' ||
    packet.time <= arena.time ||
    packet.time - arena.time > 0.15
  )
    arena.motion = null
  if (packet.state !== 'playing') return
  const offset = packet.time - now / 1000
  const motion: Motion = (arena.motion ??= {
    offset,
    arrived: now,
    fresh: true,
    error: { x: 0, y: 0 },
    frames: [],
    inputs: [],
  })
  motion.arrived = now
  motion.stamp = packet.stamp ?? null
  motion.fresh = true
  // Anchor playback to the least delayed recent packet, not the last arrival.
  motion.offset = Math.max(offset, motion.offset - 0.00025)
  motion.frames.push({
    time: packet.time,
    tanks: packet.tanks,
    shots: new Map(shots.map((shell) => [shell.serial, shell])),
  })
  if (motion.frames.length > 5) motion.frames.shift()
}
// Replay only movement since the echoed guest timestamp. Never predict combat or write to the host snapshot.
function predictDriver(
  arena: Arena,
  input: Input,
  tank: Tank,
  now: number,
  m: Motion,
) {
  const until = Math.min(now, m.arrived + predictionLimitMs)
  const previous = m.driver
  const dt = clamp((until - (m.lastDraw ?? until)) / 1000, 0, 0.05)
  m.lastDraw = until
  const { dx, dy } = input
  if (m.inputs.at(-1)?.at !== until) m.inputs.push({ at: until, dx, dy })
  while (m.inputs.length > 1 && at(m.inputs, 1).at <= until - predictionLimitMs)
    m.inputs.shift()
  const world = { ...arena, tanks: arena.tanks.slice(), tracks: [] }
  const local = { ...tank }
  world.tanks[1] = local
  function drive(command: Pick<Input, 'dx' | 'dy'>, seconds: number) {
    while (seconds > 0) {
      const step = Math.min(seconds, simulationStep)
      move(world, local, command.dx, command.dy, step)
      seconds -= step
    }
  }
  if (m.fresh) {
    const start = clamp(m.stamp ?? m.arrived, until - predictionLimitMs, until)
    for (let i = 0; i < m.inputs.length; i++) {
      const command = at(m.inputs, i)
      const end = m.inputs[i + 1]?.at ?? until
      drive(command, (end - Math.max(start, command.at)) / 1000)
    }
    m.fresh = false
    if (previous && distance(previous, local) < 45) {
      const expected = { x: local.x, y: local.y }
      Object.assign(local, previous)
      drive(input, dt)
      m.error = { x: expected.x - local.x, y: expected.y - local.y }
    } else m.error = { x: 0, y: 0 }
  } else if (previous) {
    Object.assign(local, previous)
    drive(input, dt)
  }
  const ease = 1 - Math.exp(-dt * 16)
  for (const axis of ['x', 'y'] as const) {
    const delta = m.error[axis] * ease
    const point = { x: local.x, y: local.y }
    point[axis] += delta
    if (canOccupy(world, local, point.x, point.y)) local[axis] += delta
    m.error[axis] -= delta
  }
  if (!canOccupy(world, local, local.x, local.y)) Object.assign(local, tank)
  m.driver = { x: local.x, y: local.y, angle: local.angle }
  return local
}
export function interpolate(
  arena: World,
  input: Input,
  state: State,
  now: number,
) {
  if (!arena.motion || state !== 'playing') return arena
  const motion = arena.motion
  const { frames, offset } = motion
  const time = clamp(
    now / 1000 + offset - snapshotInterval,
    at(frames, 0).time,
    arena.time + 0.06,
  )
  const extra = Math.max(0, time - arena.time)
  while (frames.length > 2 && at(frames, 1).time <= time) frames.shift()
  const a = at(frames, 0),
    b = frames[1] ?? a
  const u = b === a ? 1 : clamp((time - a.time) / (b.time - a.time), 0, 1)
  const blend = <T extends Point>(from: Point, to: Point, obj: T) => ({
    ...obj,
    x: from.x + (to.x - from.x) * u,
    y: from.y + (to.y - from.y) * u,
  })
  const tanks = arena.tanks.map((tank, i) => {
    if (!tank.alive) return tank
    if (i === 1) {
      let local
      if (
        Number.isFinite(motion.stamp) ||
        motion.driver ||
        input.dx ||
        input.dy
      )
        local = predictDriver(arena, input, tank, now, motion)
      else {
        const lead = clamp(
          now / 1000 + offset - arena.time,
          0,
          snapshotInterval,
        )
        const x = tank.x + (tank.vx || 0) * lead,
          y = tank.y + (tank.vy || 0) * lead
        local = canOccupy(arena, tank, x, y) ? { ...tank, x, y } : { ...tank }
      }
      local.aim = Math.atan2(input.y - local.y, input.x - local.x)
      return local
    }
    const from = at(a.tanks, i),
      to = at(b.tanks, i)
    if (distance(from, to) > 45 || distance(to, tank) > 45) return tank
    const pose = blend(from, to, tank)
    if (extra > 0 && b.time > a.time) {
      const k = extra / (b.time - a.time)
      const x = to.x + (to.x - from.x) * k,
        y = to.y + (to.y - from.y) * k
      if (canOccupy(arena, tank, x, y)) {
        pose.x = x
        pose.y = y
      }
    }
    const turn = to.aim - from.aim
    if (!tank.locked)
      pose.aim = from.aim + Math.atan2(Math.sin(turn), Math.cos(turn)) * u
    return pose
  })
  const shots = arena.shots.map((shell) => {
    if (extra > 0) {
      const x = shell.x + shell.dx * extra,
        y = shell.y + shell.dy * extra
      if (
        x >= 5 &&
        y >= 5 &&
        x <= arena.width - 5 &&
        y <= arena.height - 5 &&
        !arena.walls.some((w) => touches(x, y, 5, w))
      )
        return { ...shell, x, y }
      return shell
    }
    const from = a.shots.get(shell.serial),
      to = b.shots.get(shell.serial)
    if (!to) return shell
    if (!from || from.banks !== to.banks) return to
    return blend(from, to, shell)
  })
  // Animate up to impact locally, but wait for the host to trigger the landing.
  const elapsed = clamp(now / 1000 + offset - arena.time, 0, 0.1)
  const mines = arena.mines.map((m) =>
    m.flight !== undefined && m.flight > 0
      ? { ...m, flight: Math.max(0.0001, m.flight - elapsed) }
      : m,
  )
  const zones = arena.zones.map((z) => {
    if (z.kind !== 'blast') return z
    return z.delay > 0
      ? { ...z, delay: Math.max(0.0001, z.delay - elapsed) }
      : { ...z, life: Math.max(0, z.life - elapsed) }
  })
  return {
    ...arena,
    time,
    mines,
    zones,
    tanks,
    players: tanks.slice(0, 2),
    player: at(tanks, 0),
    boss: arena.boss ? at(tanks, 2) : null,
    shots,
  }
}
