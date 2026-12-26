import { Unit } from '../campaign/unit-id.ts'
import { cardinalSteps, snapToTile } from '../simulation/rules.ts'
import { canOccupy } from './arena.ts'
import { geckoHidden } from './enemies.ts'
import { clearPath, distance } from './geometry.ts'
import type { Arena, Input, Point, Tank } from './model.ts'
// Only the local preview generates P2 input. The simulation accepts two independent frames.
export function previewInputs(
  world: Arena,
  input: Input,
): [Input | null, Input | null] {
  const partner = world.players[1]
  if (!partner?.alive) return [input, null]
  if (!world.player.alive) return [null, input]
  return [input, wingman(world, partner)]
}
function wingmanPathClear(world: Arena, tank: Tank, a: Point, b: Point) {
  const steps = Math.ceil(distance(a, b) / 5)
  for (let i = 1; i <= steps; i++)
    if (
      !canOccupy(
        world,
        tank,
        a.x + ((b.x - a.x) * i) / steps,
        a.y + ((b.y - a.y) * i) / steps,
      )
    )
      return false
  return true
}
// Search from the tank to a firing position, not through the target or across a pit.
function firingRoute(world: Arena, tank: Tank, mark: Tank) {
  const start = {
    x: snapToTile(tank.x),
    y: snapToTile(tank.y),
  }
  const queue = [start],
    parent = new Map<number, Point | null>([
      [start.x + start.y * world.width, null],
    ])
  for (const point of queue) {
    if (distance(point, mark) < 390 && clearPath(point, mark, world.walls, 6)) {
      let next: Point | null | undefined = point
      while (next && !wingmanPathClear(world, tank, tank, next))
        next = parent.get(next.x + next.y * world.width)
      if (next && distance(tank, next) > 3) return next
    }
    for (const [dx, dy] of cardinalSteps) {
      const x = point.x + dx,
        y = point.y + dy,
        key = x + y * world.width
      if (parent.has(key) || !canOccupy(world, tank, x, y)) continue
      if (
        point === start &&
        !wingmanPathClear(world, tank, tank, start) &&
        !wingmanPathClear(world, tank, tank, { x, y })
      )
        continue
      parent.set(key, point)
      queue.push({ x, y })
    }
  }
  return start
}
function wingman(world: Arena, tank: Tank): Input | null {
  if (
    tank.plan &&
    (tank.planUntil ?? 0) > world.time &&
    tank.mark?.alive &&
    (!tank.waypoint || distance(tank, tank.waypoint) > 4)
  )
    return { ...tank.plan, mine: false, fire: false }
  let mark,
    open = false,
    best = Infinity
  for (const enemy of world.tanks) {
    if (!enemy.id || !enemy.alive || geckoHidden(world, enemy)) continue
    const visible = clearPath(tank, enemy, world.walls, 6)
    const score =
      distance(tank, enemy) +
      (visible ? 0 : 350) -
      (tank.mark === enemy ? 70 : 0)
    if (score < best) {
      best = score
      mark = enemy
      open = visible
    }
  }
  if (!mark) return null
  const prior = tank.mark === mark ? tank.waypoint : null
  tank.mark = mark
  const range = distance(tank, mark),
    angle = Math.atan2(mark.y - tank.y, mark.x - tank.x)
  const side = Math.sin(world.time * 1.7) > 0 ? 1 : -1
  let dx = -side * Math.sin(angle),
    dy = side * Math.cos(angle)
  tank.waypoint = null
  if (!open || range > 425) {
    const point =
        prior &&
        distance(tank, prior) > 4 &&
        wingmanPathClear(world, tank, tank, prior)
          ? prior
          : firingRoute(world, tank, mark),
      heading = Math.atan2(point.y - tank.y, point.x - tank.x)
    tank.waypoint = point
    dx = Math.cos(heading)
    dy = Math.sin(heading)
  } else if (range < 155) {
    dx = -Math.cos(angle)
    dy = -Math.sin(angle)
  }
  let mine = false
  if (
    range < 165 &&
    (mark.id === Unit.Hound ||
      mark.id === Unit.Ram ||
      mark.id === Unit.Ironbark) &&
    !((tank.nextMine ?? 0) > world.time)
  ) {
    mine = true
    tank.nextMine = world.time + 4
  }
  for (const shell of world.shots) {
    if (!shell.owner.id) continue
    const speed = Math.hypot(shell.dx, shell.dy),
      x = tank.x - shell.x,
      y = tank.y - shell.y
    const along = (x * shell.dx + y * shell.dy) / speed,
      across = (y * shell.dx - x * shell.dy) / speed
    if (along > 0 && along < 130 && Math.abs(across) < 31) {
      const sign = across < 0 ? -1 : 1
      tank.waypoint = null
      dx = (-sign * shell.dy) / speed
      dy = (sign * shell.dx) / speed
      break
    }
  }
  const hazard =
    world.mines.find((m) => distance(tank, m) < 118) ??
    world.zones.find((z) => distance(tank, z) < z.radius + 40)
  if (hazard) {
    tank.waypoint = null
    const escape = Math.atan2(tank.y - hazard.y, tank.x - hazard.x)
    dx = Math.cos(escape)
    dy = Math.sin(escape)
  }
  if (!tank.waypoint) {
    const heading = Math.atan2(dy, dx)
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = heading + (turn * Math.PI) / 4
      const x = Math.cos(a),
        y = Math.sin(a)
      if (
        wingmanPathClear(world, tank, tank, {
          x: tank.x + 32 * x,
          y: tank.y + 32 * y,
        })
      ) {
        dx = x
        dy = y
        break
      }
    }
  }
  const fire =
    open &&
    !((tank.fireAt ?? 0) > world.time) &&
    tank.ammo > 0 &&
    tank.cool <= 0
  if (fire) tank.fireAt = world.time + 0.64
  tank.planUntil = world.time + 0.11
  tank.plan = { dx, dy, x: mark.x, y: mark.y, fire, mine }
  return tank.plan
}
