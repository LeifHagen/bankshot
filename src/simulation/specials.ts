import { Chapter } from '../campaign/chapters.ts'
import { Unit } from '../campaign/unit-id.ts'
import { damage, launchShell } from './combat.ts'
import { clamp, clearPath, distance, touches } from './geometry.ts'
import type { Arena, Emit, Point, Rect, Tank } from './model.ts'
import { units } from './units.ts'
export const blastLife = 0.95
export function markZone(
  world: Arena,
  tank: Tank,
  emit: Emit,
  player = tank.focus ?? world.player,
) {
  const lead = 0.32
  const x = clamp(player.x + player.vx * lead, 25, world.width - 25),
    y = clamp(player.y + player.vy * lead, 25, world.height - 25)
  const target = [...world.walls, ...world.pits].some((w) =>
    touches(x, y, 18, w),
  )
    ? player
    : { x, y }
  world.zones.push({
    x: target.x,
    y: target.y,
    kind: 'blast',
    radius: 65,
    delay: 1.2,
    life: blastLife,
    fromX: tank.x,
    fromY: tank.y - 17,
    color: units[tank.id].color,
  })
  emit('lob', tank.x, tank.y, units[tank.id].color)
}
function blinkSpot(world: Arena, tank: Tank) {
  const blocks = [...world.walls, ...world.pits]
  const player = tank.focus ?? world.player
  for (let i = 0; i < 16; i++) {
    const a = tank.phase + world.time * 0.8 + i * 2.4
    const point = {
      x: player.x + 330 * Math.cos(a),
      y: player.y + 330 * Math.sin(a),
    }
    if (
      distance(tank, point) > 220 &&
      validSpot(world, point) &&
      clearPath(point, player, blocks, 5)
    )
      return point
  }
  return null
}
function validSpot(world: Arena, player: Point) {
  return (
    player.x >= 25 &&
    player.y >= 25 &&
    player.x <= world.width - 25 &&
    player.y <= world.height - 25 &&
    ![...world.walls, ...world.pits].some((w) =>
      touches(player.x, player.y, 23, w),
    ) &&
    !world.tanks.some(
      (tank) => tank.alive && distance(tank, player) < (tank.id ? 48 : 150),
    )
  )
}
export function sprinkler(world: Arena, tank: Tank, dt: number, emit: Emit) {
  tank.locked = tank.cool < 0.55
  if (!tank.locked) tank.aim += dt * 0.65
  if (tank.cool > 0) return
  for (let n = 0; n < 4; n++)
    launchShell(
      world,
      tank,
      tank.aim + (n * Math.PI) / 2,
      units[Unit.Sprinkler].shellSpeed,
      0,
      n === 0 ? emit : () => {},
    )
  tank.aim += Math.PI / 8
  tank.burst = (tank.burst + 1) % 3
  tank.cool = tank.burst ? 0.36 : units[Unit.Sprinkler].delay
}
export function specialTurn(world: Arena, tank: Tank, dt: number, emit: Emit) {
  if (tank.id === Unit.Mirage) {
    if ((tank.mine -= dt) > 0) return
    if (tank.destination) {
      if (validSpot(world, tank.destination)) {
        emit('ping', tank.x, tank.y, units[tank.id].color)
        tank.x = tank.destination.x
        tank.y = tank.destination.y
        tank.locked = false
        tank.cool = 1
        emit('ping', tank.x, tank.y, units[tank.id].color)
      }
      tank.destination = null
      tank.mine = 3.1
    } else {
      tank.destination = blinkSpot(world, tank)
      tank.mine = 0.95
    }
  } else if (tank.id === Unit.Caldera && (tank.mine -= dt) <= 0) {
    markZone(world, tank, emit)
    tank.mine = 3.8
  }
}
export function ventPhase(world: Arena, w: Rect) {
  return (world.time + (w.x + w.y) / 250) % 5
}
export function updateZones(world: Arena, dt: number, emit: Emit) {
  if (world.chapter === Chapter.EmberRift)
    for (const player of world.players)
      if (
        player.alive &&
        world.terrain.some(
          (w) =>
            ventPhase(world, w) >= 3.8 && touches(player.x, player.y, 10, w),
        )
      )
        damage(player, 1, emit)
  if (!world.zones.length) return
  for (const z of world.zones) {
    if (z.delay > 0) {
      z.delay -= dt
      if (z.delay <= 0 && z.kind === 'blast')
        emit('eruption', z.x, z.y, '#ff822d')
      continue
    }
    z.life -= dt
    for (const player of world.players)
      if (player.alive && distance(player, z) < z.radius + 10)
        damage(player, 1, emit)
  }
  world.zones = world.zones.filter((z) => z.life > 0)
}
