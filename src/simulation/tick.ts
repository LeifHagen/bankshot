import { at } from '../at.ts'
import { Unit } from '../campaign/unit-id.ts'
import { trackLifetime } from '../simulation/rules.ts'
import { magazineSize, move } from './arena.ts'
import { bossTurn } from './bosses.ts'
import { advance, damage, mine, shoot } from './combat.ts'
import { chooseTarget, enemyTurn } from './enemies.ts'
import { distance, touches } from './geometry.ts'
import type { Arena, Emit, Input } from './model.ts'
import { updateZones } from './specials.ts'
import { units } from './units.ts'
export function tick(
  world: Arena,
  firstInput: Input | null,
  dt: number,
  emit: Emit,
  secondInput: Input | null = null,
) {
  world.time += dt
  while (
    world.tracks.length &&
    world.time - at(world.tracks, 0).time > trackLifetime
  )
    world.tracks.shift()
  for (const tank of world.tanks) {
    if (!tank.alive) continue
    tank.cool -= dt
    tank.flash = Math.max(0, tank.flash - dt)
    tank.recoil = Math.max(0, tank.recoil - dt * 7)
    if (!tank.id) {
      if (tank.reload > 0 && (tank.reload -= dt) <= 0) tank.ammo = magazineSize
      const input = tank.slot === 0 ? firstInput : secondInput
      if (!input) {
        tank.vx = 0
        tank.vy = 0
        continue
      }
      const { x, y } = tank
      move(world, tank, input.dx, input.dy, dt)
      tank.vx = (tank.x - x) / dt
      tank.vy = (tank.y - y) / dt
      tank.aim = Math.atan2(input.y - tank.y, input.x - tank.x)
      if (input.fire) shoot(world, tank, emit)
      if (input.mine) mine(world, tank)
      continue
    }
    if (world.mission) chooseTarget(world, tank)
    if (tank === world.boss) bossTurn(world, tank, dt, emit)
    else enemyTurn(world, tank, dt, emit)
  }
  for (const shell of world.shots)
    if (!shell.dead) advance(world, shell, dt, emit)
  world.shots = world.shots.filter((shell) => !shell.dead)
  updateZones(world, dt, emit)
  for (const m of world.mines) {
    if (m.flight !== undefined && m.flight > 0) {
      m.flight -= dt
      if (m.flight <= 0) emit('ping', m.x, m.y, units[Unit.Mortar].color)
      continue
    }
    m.life -= dt
    m.arm -= dt
    if (
      m.arm <= 0 &&
      m.life > 0.16 &&
      world.tanks.some(
        (tank) =>
          tank.alive &&
          (tank.id === Unit.Player) !== (m.owner.id === Unit.Player) &&
          distance(tank, m) < 65,
      )
    )
      m.life = 0.16
    if (m.life <= 0) {
      emit('boom', m.x, m.y, '#ffb838')
      world.walls = world.walls.filter(
        (w) => !w.crate || !touches(m.x, m.y, 92, w),
      )
      for (const tank of world.tanks)
        if (
          tank.alive &&
          (m.owner.id || tank.id || m.owner === tank) &&
          distance(tank, m) < 110
        ) {
          damage(tank, 3, emit)
        }
      for (const o of world.mines)
        if (
          !(o.flight !== undefined && o.flight > 0) &&
          o.life > 0 &&
          distance(m, o) < 100
        )
          o.life = Math.min(o.life, 0.08)
    }
  }
  world.mines = world.mines.filter((m) => m.life > 0)
  return !world.players.some((tank) => tank.alive)
    ? 'lost'
    : world.tanks.some((tank) => tank.id && tank.alive)
      ? 'playing'
      : 'won'
}
