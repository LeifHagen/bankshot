import { Unit } from '../campaign/unit-id.ts'
import { move } from './arena.ts'
import { launchShell } from './combat.ts'
import { bankAngle, lob, pursue, ramContact } from './enemies.ts'
import { clamp, clearPath, distance } from './geometry.ts'
import type { Arena, Emit, Tank } from './model.ts'
import { markZone } from './specials.ts'
import { units } from './units.ts'

function crucibleTurn(
  world: Arena,
  tank: Tank,
  player: Tank,
  urgent: boolean,
  dt: number,
  emit: Emit,
) {
  const range = distance(tank, player),
    angle = Math.atan2(player.y - tank.y, player.x - tank.x)
  // Keep pressure on cover and on the second gunner, even without a direct firing lane.
  if ((tank.mine -= dt) <= 0) {
    const other = world.players.find((o) => o.alive && o !== player)
    markZone(world, tank, emit, other ?? player)
    tank.mine = urgent ? 1.85 : 2.65
  }
  if (tank.locked) {
    if (tank.cool > 0) return
    for (const offset of tank.lanes ?? [])
      launchShell(
        world,
        tank,
        tank.aim + offset,
        tank.attack === 'fan' ? 355 : 505,
        0,
        emit,
      )
    tank.locked = false
    tank.shield = false
    if (tank.attack === 'fan') {
      tank.attack = 'track'
      tank.cool = urgent ? 0.2 : 0.32
    } else {
      tank.attack = 'recover'
      tank.cool = urgent ? 0.55 : 0.85
    }
    return
  }
  if (tank.attack === 'recover') {
    if (tank.cool > 0) return
    tank.attack = 'hunt'
    tank.cool = urgent ? 0.32 : 0.55
  }
  if (tank.attack === 'track') {
    const lead = Math.min(0.65, range / (505 * world.enemySpeed) + 0.18)
    tank.aim = Math.atan2(
      player.y + player.vy * lead - tank.y,
      player.x + player.vx * lead - tank.x,
    )
    if (tank.cool <= 0) {
      tank.attack = 'strike'
      tank.locked = true
      tank.lanes = [0]
      tank.cool = urgent ? 0.32 : 0.46
    }
    return
  }
  tank.shield = true
  const visible = clearPath(tank, player, world.walls, 5)
  if (visible && range < 700 && tank.cool <= 0) {
    const spread = clamp(Math.atan2(145, range), 0.2, 0.65)
    tank.attack = 'fan'
    tank.aim = angle
    tank.locked = true
    tank.cool = urgent ? 0.46 : 0.62
    tank.lanes = urgent
      ? [-2 * spread, -spread, 0, spread, 2 * spread]
      : [-spread, 0, spread]
    return
  }
  if (!visible || range > 280) pursue(world, tank, dt)
  else {
    const side = Math.sin(world.time * 2) > 0 ? 1 : -1
    move(world, tank, -Math.sin(angle) * side, Math.cos(angle) * side, dt)
  }
  tank.aim = angle
}
export function bossTurn(world: Arena, tank: Tank, dt: number, emit: Emit) {
  const player = tank.focus ?? world.player,
    urgent = tank.hp <= tank.maxHp / 2
  if (tank.id === Unit.Crucible)
    return crucibleTurn(world, tank, player, urgent, dt, emit)
  const angle = Math.atan2(player.y - tank.y, player.x - tank.x)
  const range = distance(tank, player)
  if (tank.id === Unit.VanishingSun && !tank.locked) {
    const delta = Math.atan2(
      Math.sin(angle - tank.aim),
      Math.cos(angle - tank.aim),
    )
    tank.aim += clamp(delta, -5 * dt, 5 * dt)
  }
  if (tank.id === Unit.KingRicochet && (tank.mine -= dt) <= 0) {
    lob(world, tank, emit)
    tank.mine = urgent ? 2.7 : 3.8
  }
  if (tank.charging) {
    const before = { x: tank.x, y: tank.y }
    move(world, tank, Math.cos(tank.aim), Math.sin(tank.aim), dt)
    ramContact(world, tank, 53, emit)
    if (tank.cool <= 0 || distance(before, tank) < 0.6) {
      tank.charging = false
      tank.recovering = true
      tank.cool = urgent ? 0.78 : 1.15
      emit('ping', tank.x, tank.y, units[tank.id].color)
    }
    return
  }
  if (tank.recovering) {
    if (tank.cool > 0) return
    tank.recovering = false
    tank.cool = 0.45
  }
  if (tank.locked) {
    if (tank.cool > 0) return
    if (tank.attack === 'ram') {
      tank.charging = true
      tank.locked = false
      tank.cool = 1
      tank.shield = false
      tank.nextShot = true
      return
    }
    const sweep = tank.id === Unit.VanishingSun
    const offset = sweep ? (tank.burst - 3) * 0.14 : 0
    launchShell(
      world,
      tank,
      tank.aim + offset,
      units[tank.id].shellSpeed,
      units[tank.id].bounces,
      emit,
    )
    if (sweep && ++tank.burst < 7) {
      tank.cool = 0.12
      return
    }
    tank.burst = 0
    tank.locked = false
    tank.nextShot = false
    tank.cool = urgent ? 0.87 : 1.32
    return
  }
  const visible = clearPath(tank, player, world.walls, 5)
  const lane =
    tank.id === Unit.Ironbark &&
    clearPath(tank, player, [...world.walls, ...world.pits], tank.radius - 0.01)
  tank.shield = tank.id === Unit.Ironbark
  if (tank.cool <= 0) {
    const bank =
      tank.id === Unit.KingRicochet ? bankAngle(world, tank) : undefined
    const aligned =
      tank.id !== Unit.VanishingSun || Math.cos(angle - tank.aim) > 0.99999
    if (aligned && (visible || bank !== undefined)) {
      tank.attack = lane && !tank.nextShot && range < 650 ? 'ram' : 'shot'
      if (tank.id !== Unit.VanishingSun) tank.aim = bank ?? angle
      tank.locked = true
      tank.shield = false
      tank.cool =
        tank.attack === 'ram' ? 0.7 : tank.id === Unit.Ironbark ? 0.95 : 0.62
      return
    }
  }
  if (!visible || range > (tank.id === Unit.Ironbark ? 190 : 350))
    pursue(world, tank, dt)
  else {
    const side = Math.sin(world.time * 2) > 0 ? 1 : -1
    move(world, tank, -Math.sin(angle) * side, Math.cos(angle) * side, dt)
    if (tank.id !== Unit.VanishingSun) tank.aim = angle
  }
}
