import { Unit } from '../campaign/unit-id.ts'
import { cardinalSteps, snapToTile } from '../simulation/rules.ts'
import { move } from './arena.ts'
import { damage, shoot } from './combat.ts'
import { clamp, clearPath, distance, touches } from './geometry.ts'
import type { Arena, Emit, Point, Tank } from './model.ts'
import { specialTurn, sprinkler } from './specials.ts'
import { units } from './units.ts'
export function geckoHidden(world: Pick<Arena, 'players'>, tank: Tank) {
  return (
    tank.id === Unit.Gecko &&
    !tank.locked &&
    !tank.recoil &&
    !world.players.some(
      (player) => player.alive && distance(tank, player) <= 85,
    )
  )
}
export function chooseTarget(world: Arena, tank: Tank) {
  if (
    tank.focus?.alive &&
    (tank.locked || tank.charging || (tank.reevaluate ?? 0) > world.time)
  )
    return
  let best = Infinity
  for (const player of world.players) {
    if (!player.alive) continue
    const cost =
      distance(tank, player) +
      (clearPath(tank, player, world.walls, 5) ? 0 : 300) -
      (tank.focus === player ? 80 : 0)
    if (cost < best) {
      best = cost
      tank.focus = player
    }
  }
  tank.reevaluate = world.time + 0.22
}
export function ramContact(
  world: Arena,
  tank: Tank,
  reach: number,
  emit: Emit,
) {
  for (const player of world.players)
    if (player.alive && distance(player, tank) < reach) damage(player, 1, emit)
}
// Search from the target so the first visible tile gives the pursuer a shortcut.
function waypoint(
  world: Arena,
  tank: Tank,
  player = tank.focus ?? world.player,
) {
  const blocks = [
    ...world.walls,
    ...world.pits,
    ...world.tanks
      .filter((o) => o.id && o !== tank && o !== player && o.alive)
      .map((o) => ({ x: o.x - 22, y: o.y - 22, width: 44, height: 44 })),
  ]
  const clearance = tank.radius - 0.01
  if (clearPath(tank, player, blocks, clearance)) return player
  const queue = [{ x: snapToTile(player.x), y: snapToTile(player.y) }]
  const seen = new Set()
  for (const point of queue) {
    if (clearPath(tank, point, blocks, clearance)) return point
    for (const [dx, dy] of cardinalSteps) {
      const x = point.x + dx,
        y = point.y + dy,
        key = y * world.width + x
      if (
        x < 0 ||
        x > world.width ||
        y < 0 ||
        y > world.height ||
        seen.has(key)
      )
        continue
      seen.add(key)
      if (!blocks.some((w) => touches(x, y, clearance, w))) queue.push({ x, y })
    }
  }
  return player
}
export function bankAngle(world: Arena, tank: Tank) {
  const player = tank.focus ?? world.player
  // Reflect the target across each rail and check both legs of the shot.

  const rails: [keyof Point, number][] = [
    ['y', 5],
    ['y', world.height - 5],
    ['x', 5],
    ['x', world.width - 5],
  ]
  for (const [axis, edge] of rails) {
    const mirror = { x: player.x, y: player.y }
    mirror[axis] = 2 * edge - player[axis]
    const k = (edge - tank[axis]) / (mirror[axis] - tank[axis])
    const rail = {
      x: tank.x + k * (mirror.x - tank.x),
      y: tank.y + k * (mirror.y - tank.y),
    }
    if (
      clearPath(tank, rail, world.walls, 6) &&
      clearPath(rail, player, world.walls, 6)
    )
      return Math.atan2(rail.y - tank.y, rail.x - tank.x)
  }
  return undefined
}
function dodge(world: Arena, tank: Tank, dt: number) {
  tank.dodge -= dt
  if (tank.dodge <= 0) {
    for (const shell of world.shots) {
      if (shell.owner.id) continue
      const x = tank.x - shell.x,
        y = tank.y - shell.y,
        speed = Math.hypot(shell.dx, shell.dy)
      const along = (x * shell.dx + y * shell.dy) / speed,
        offset = (y * shell.dx - x * shell.dy) / speed
      if (along < 0 || along > 190 || Math.abs(offset) > 34) continue
      const side = offset >= 0 ? 1 : -1
      tank.dx = (-side * shell.dy) / speed
      tank.dy = (side * shell.dx) / speed
      const dest = { x: tank.x + tank.dx * 75, y: tank.y + tank.dy * 75 }
      if (
        dest.x < 21 ||
        dest.x > world.width - 21 ||
        dest.y < 21 ||
        dest.y > world.height - 21 ||
        !clearPath(tank, dest, [...world.pits, ...world.walls], 21)
      ) {
        tank.dx *= -1
        tank.dy *= -1
      }
      tank.dash = 0.26
      tank.dodge = 1.65
      break
    }
  }
  if (tank.dash > 0) {
    move(world, tank, tank.dx, tank.dy, dt)
    tank.dash -= dt
  }
}
export const flightTime = 1.05
export function lob(world: Arena, tank: Tank, emit: Emit) {
  const player = tank.focus ?? world.player
  const blocks = [...world.walls, ...world.pits]
  for (const lead of [0.7, 0.45, 0.2, 0]) {
    const x = clamp(player.x + player.vx * lead, 16, world.width - 16),
      y = clamp(player.y + player.vy * lead, 16, world.height - 16)
    if (blocks.some((w) => touches(x, y, 15, w))) continue
    world.mines.push({
      x,
      y,
      fromX: tank.x,
      fromY: tank.y,
      flight: flightTime,
      owner: tank,
      life: 5,
      arm: 0.18,
    })
    emit('lob', tank.x, tank.y, units[Unit.Mortar].color)
    break
  }
}
export function pursue(world: Arena, tank: Tank, dt: number) {
  if (
    !tank.target ||
    world.time >= (tank.repath ?? 0) ||
    distance(tank, tank.target) < 3
  ) {
    tank.target = waypoint(world, tank)
    tank.repath = world.time + 0.12
  }
  const heading = Math.atan2(tank.target.y - tank.y, tank.target.x - tank.x)
  if (tank.id !== Unit.VanishingSun) tank.aim = heading
  move(world, tank, Math.cos(heading), Math.sin(heading), dt)
}
export function enemyTurn(world: Arena, tank: Tank, dt: number, emit: Emit) {
  const player = tank.focus ?? world.player,
    phase = world.time + tank.phase
  if (tank.id === Unit.Ram) {
    if (tank.charging) {
      const before = { x: tank.x, y: tank.y }
      move(world, tank, Math.cos(tank.aim), Math.sin(tank.aim), dt)
      ramContact(world, tank, 49, emit)
      if (tank.cool <= 0 || distance(tank, before) < 0.5) {
        tank.charging = false
        tank.cool = 1.35
        emit('ping', tank.x, tank.y, units[Unit.Ram].color)
      }
      return
    }
    if (tank.locked) {
      if (tank.cool <= 0) {
        tank.locked = false
        tank.charging = true
        tank.cool = 0.85
      }
      return
    }
    if (
      tank.cool <= 0 &&
      clearPath(tank, player, [...world.walls, ...world.pits], 21)
    ) {
      tank.aim = Math.atan2(player.y - tank.y, player.x - tank.x)
      tank.locked = true
      tank.cool = 0.55
      return
    }
  }
  if (
    tank.id === Unit.Hound ||
    tank.id === Unit.Ram ||
    (tank.id === Unit.Gecko && !tank.locked && distance(player, tank) > 260)
  ) {
    pursue(world, tank, dt)
    if (tank.id !== Unit.Gecko) ramContact(world, tank, 47, emit)
    if (tank.id !== Unit.Gecko) return
  }
  if (tank.id === Unit.Sprinkler) return sprinkler(world, tank, dt, emit)
  if (tank.id >= Unit.Jack) specialTurn(world, tank, dt, emit)
  if (tank.id === Unit.Skipper) dodge(world, tank, dt)
  if (tank.id === Unit.Mortar && (tank.mine -= dt) <= 0) {
    lob(world, tank, emit)
    tank.mine = 2.85
  }
  if (!tank.locked) {
    if (tank.id === Unit.Mortar)
      move(world, tank, Math.cos(phase * 0.97), Math.sin(phase * 1.68), dt)
    if (
      tank.id === Unit.Prism ||
      tank.id === Unit.Hornet ||
      tank.id === Unit.Tempest ||
      (tank.id >= Unit.Jack && tank.id !== Unit.Mirage) ||
      (tank.id === Unit.Gecko && distance(player, tank) <= 260)
    ) {
      const angle = Math.atan2(player.y - tank.y, player.x - tank.x),
        side = Math.sin(phase) > 0 ? 1 : -1
      move(world, tank, -side * Math.sin(angle), side * Math.cos(angle), dt)
    }
    const lead =
      tank.id === Unit.Sentry
        ? Math.min(
            0.86,
            distance(tank, player) / units[Unit.Sentry].shellSpeed + 0.2,
          )
        : 0
    const target = {
      x: clamp(player.x + player.vx * lead, 21, world.width - 21),
      y: clamp(player.y + player.vy * lead, 21, world.height - 21),
    }
    const charge =
      tank.id === Unit.Flare
        ? 0.72
        : tank.id === Unit.Bastion
          ? 0.95
          : tank.id >= Unit.Gecko
            ? 0.53
            : 0.24
    const bank =
      (tank.id === Unit.Prism || tank.id === Unit.Jack) && tank.cool <= charge
        ? bankAngle(world, tank)
        : undefined
    tank.aim = bank ?? Math.atan2(target.y - tank.y, target.x - tank.x)
    if (
      tank.cool <= charge &&
      (bank !== undefined || clearPath(tank, target, world.walls, 5))
    ) {
      tank.cool = charge
      tank.locked = true
    }
  }
  if (tank.locked && tank.cool <= 0) shoot(world, tank, emit)
}
