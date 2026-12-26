import { Unit } from '../campaign/unit-id.ts'
import { reloadTime } from './arena.ts'
import { distance, touches } from './geometry.ts'
import type { Arena, Emit, Shell, Tank } from './model.ts'
import { units } from './units.ts'
export function shoot(world: Arena, tank: Tank, emit: Emit) {
  const { shellSpeed: speed, delay, bounces: banks } = units[tank.id]
  if (
    tank.cool > 0 ||
    !tank.ammo ||
    (tank.id &&
      world.shots.filter((shell) => shell.owner === tank).length >=
        (tank.id === Unit.Tempest ? 7 : 3))
  )
    return
  const a =
    tank.aim +
    (tank.id === Unit.Hornet
      ? (tank.burst - 1) * 0.19
      : tank.id === Unit.Tempest
        ? (tank.burst - 3) * 0.145
        : 0)
  launchShell(world, tank, a, speed, banks, emit)
  if (!tank.id) {
    tank.ammo--
    tank.reload = reloadTime
  }
  if (tank.id === Unit.Hornet) tank.burst = (tank.burst + 1) % 3
  if (tank.id === Unit.Tempest) tank.burst = (tank.burst + 1) % 7
  tank.cool = tank.burst ? (tank.id === Unit.Tempest ? 0.105 : 0.16) : delay
  tank.locked = !!tank.burst
}
export function launchShell(
  world: Arena,
  tank: Tank,
  a: number,
  speed: number,
  banks: number,
  emit: Emit,
) {
  if (tank.id) speed *= world.enemySpeed
  world.shots.push({
    serial: ++world.shotSerial,
    x: tank.x,
    y: tank.y,
    dx: speed * Math.cos(a),
    dy: speed * Math.sin(a),
    owner: tank,
    banks,
    armed: false,
    travel: 0,
    nextEmber: 40,
  })
  tank.recoil = 1
  emit(
    'fire',
    tank.x + 30 * Math.cos(a),
    tank.y + 30 * Math.sin(a),
    units[tank.id].color,
  )
}
export function mine(world: Arena, tank: Tank) {
  if (world.mines.filter((m) => m.owner === tank).length < 2)
    world.mines.push({ x: tank.x, y: tank.y, owner: tank, life: 7, arm: 0.45 })
}
export function damage(tank: Tank, amount: number, emit: Emit) {
  tank.hp = Math.max(0, tank.hp - amount)
  tank.alive = tank.hp > 0
  tank.flash = 0.15
  emit(tank.alive ? 'hit' : 'boom', tank.x, tank.y, units[tank.id].color)
}
export function advance(world: Arena, shell: Shell, dt: number, emit: Emit) {
  let hit = false
  shell.travel += Math.hypot(shell.dx, shell.dy) * dt
  for (const axis of ['x', 'y'] as const) {
    const key = axis === 'x' ? 'dx' : 'dy'
    const old = shell[axis]
    shell[axis] += shell[key] * dt
    if (
      shell[axis] < 5 ||
      shell[axis] > (axis === 'x' ? world.width - 5 : world.height - 5) ||
      world.walls.some((w) => touches(shell.x, shell.y, 5, w))
    ) {
      shell[axis] = old
      shell[key] *= -1
      hit = true
    }
  }
  if (hit) {
    emit('ping', shell.x, shell.y, '#ffdb83')
    if (shell.banks-- <= 0) {
      shell.dead = true
      return
    }
    if (shell.owner.id === Unit.Jack && !shell.armed) {
      shell.dx *= 2.45
      shell.dy *= 2.45
    }
    shell.armed = true
  }
  if (
    (shell.owner.id === Unit.Cinder || shell.owner.id === Unit.Crucible) &&
    shell.travel >= shell.nextEmber
  ) {
    shell.nextEmber += 15
    if (!world.pits.some((w) => touches(shell.x, shell.y, 1, w)))
      world.zones.push({
        x: shell.x,
        y: shell.y,
        kind: 'ember',
        radius: 11,
        delay: 0.12,
        life: 1.45,
      })
  }
  for (const o of world.shots)
    if (
      shell !== o &&
      !o.dead &&
      !(
        shell.owner === o.owner &&
        (shell.owner.id === Unit.Sprinkler || shell.owner.id === Unit.Crucible)
      ) &&
      distance(shell, o) < 11
    ) {
      o.dead = shell.dead = true
      emit('ping', shell.x, shell.y, 'white')
      return
    }
  for (const m of world.mines)
    if (
      !(m.flight !== undefined && m.flight > 0) &&
      distance(shell, m) < 16 &&
      (m.owner !== shell.owner || shell.armed || shell.travel > 24)
    ) {
      m.life = 0
      shell.dead = true
      return
    }
  for (const tank of world.tanks)
    if (
      tank.alive &&
      (tank.id || shell.owner.id || tank === shell.owner) &&
      (tank !== shell.owner ||
        (shell.armed &&
          tank.id !== Unit.Prism &&
          tank.id !== Unit.Jack &&
          tank !== world.boss)) &&
      distance(tank, shell) < tank.radius + 3
    ) {
      if (
        (tank.id === Unit.Hound ||
          (tank.id === Unit.Bastion && !tank.locked) ||
          tank.shield ||
          tank.charging) &&
        (shell.x - tank.x) * Math.cos(tank.aim) +
          (shell.y - tank.y) * Math.sin(tank.aim) >
          6
      ) {
        shell.dead = true
        emit('ping', shell.x, shell.y, units[tank.id].color)
        return
      }
      damage(tank, 1, emit)
      shell.dead = true
      return
    }
}
