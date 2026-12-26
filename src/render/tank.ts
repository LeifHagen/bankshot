import { Unit } from '../campaign/unit-id.ts'
import { geckoHidden } from '../simulation/enemies.ts'
import { clearPath, distance } from '../simulation/geometry.ts'
import type { Arena, Tank } from '../simulation/model.ts'
import { units } from '../simulation/units.ts'
import { gold, ink, partnerWhite, white } from './palette.ts'
import { box, dot, label, ring, star } from './primitives.ts'
import type { State } from './types.ts'
export function wreck(
  ctx: CanvasRenderingContext2D,
  tank: Tank,
  boss: boolean,
) {
  const paint = tank.slot === 1 ? white : units[tank.id].color
  ctx.save()
  ctx.translate(tank.x, tank.y)
  ctx.rotate(tank.angle)
  if (boss) ctx.scale(1.3, 1.3)
  const soot = ctx.createRadialGradient(0, 0, 4, 0, 0, 24)
  soot.addColorStop(0, '#261822b8')
  soot.addColorStop(1, '#30152400')
  dot(ctx, 0, 0, 24, soot)
  ctx.globalAlpha = 0.84
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.translate(side * 2, side * 10)
    ctx.rotate(side * 0.19)
    box(ctx, -12, -3, 22, 6, 2, '#2d2228')
    for (let x = -10; x < 9; x += 5) box(ctx, x, -2, 3, 3, 1, '#765444')
    ctx.restore()
  }
  box(ctx, -11, -8, 22, 16, 3, '#392732')
  box(ctx, -10, -8, 20, 13, 2, '#936043')
  box(ctx, -10, -8, 15, 3, 1, paint)
  dot(ctx, -2, 0, 6, '#37232a')
  dot(ctx, -2, 0, 3, '#1d1923')
  ctx.rotate(tank.aim - tank.angle + 0.7)
  box(ctx, 9, -2, 10, 5, 1, '#302633')
  dot(ctx, 9, 1, 6, '#392634')
  dot(ctx, 9, -1, 4.5, paint)
  dot(ctx, 9, -1, 4.5, '#371c29aa')
  box(ctx, -17, 4, 4, 3, 1, '#583423')
  box(ctx, -13, -12, 3, 3, 1, '#2e2329')
  ctx.restore()
}
export function drawTank(
  ctx: CanvasRenderingContext2D,
  tank: Tank & { treadOffset?: number },
  world: Pick<Arena, 'boss' | 'players' | 'walls' | 'width' | 'height'>,
  state: State,
) {
  if ((state === 'playing' || state === 'paused') && geckoHidden(world, tank))
    return
  const color =
    tank.flash > 0
      ? white
      : tank.slot === 1
        ? partnerWhite
        : units[tank.id].color
  ctx.save()
  ctx.translate(tank.x, tank.y)
  if (
    tank.id === Unit.VanishingSun &&
    state === 'playing' &&
    !tank.locked &&
    tank.recoil === 0 &&
    !world.players.some(
      (player) => player.alive && distance(tank, player) <= 150,
    )
  )
    ctx.globalAlpha = 0.2
  if ((tank.id === Unit.Ram || tank.attack === 'ram') && tank.locked) {
    ctx.save()
    ctx.rotate(tank.aim)
    box(ctx, 0, -17, tank === world.boss ? 530 : 450, 34, 4, '#ff342d60')
    ctx.restore()
  }
  if (tank.id === Unit.Crucible && tank.locked) {
    for (const offset of tank.lanes ?? []) {
      ctx.save()
      const a = tank.aim + offset
      ctx.rotate(a)
      const strike = tank.attack === 'strike'
      let length = 0,
        limit = Math.hypot(world.width, world.height)
      while (limit - length > 1) {
        const mid = (length + limit) / 2,
          point = {
            x: tank.x + mid * Math.cos(a),
            y: tank.y + mid * Math.sin(a),
          }
        if (
          point.x > 0 &&
          point.x < world.width &&
          point.y > 0 &&
          point.y < world.height &&
          clearPath(tank, point, world.walls, 5)
        )
          length = mid
        else limit = mid
      }
      if (length <= 34) {
        ctx.restore()
        continue
      }
      box(ctx, 34, -7, length - 34, 14, 6, strike ? '#ff375444' : '#ff9b2e33')
      ctx.setLineDash(strike ? [16, 5] : [7, 9])
      ctx.beginPath()
      ctx.moveTo(34, 0)
      ctx.lineTo(length, 0)
      ctx.strokeStyle = strike ? '#ffeddb' : '#ffbf51'
      ctx.lineWidth = strike ? 3 : 2
      ctx.stroke()
      ctx.restore()
    }
  }
  if (tank.id === Unit.VanishingSun && tank.locked && !tank.burst) {
    ctx.save()
    ctx.rotate(tank.aim)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, 600, -0.42, 0.42)
    ctx.fillStyle = '#ffbf482c'
    ctx.fill()
    ctx.restore()
  }
  if (
    (tank.id === Unit.Flare || tank.id === Unit.KingRicochet) &&
    tank.locked
  ) {
    ctx.save()
    ctx.rotate(tank.aim)
    box(ctx, 0, -1, 1700, 2, 0, '#ff428abe')
    ctx.restore()
  }
  if (tank === world.boss) {
    ctx.scale(1.32, 1.32)
    ring(ctx, 0, -5, 33, tank.hp <= tank.maxHp / 2 ? '#ff463b' : gold, 3)
  }
  ctx.save()
  ctx.translate(5, 5)
  ctx.rotate(tank.angle)
  box(ctx, -24, -22, 50, 46, 10, '#35233d45')
  ctx.restore()
  ctx.save()
  ctx.rotate(tank.angle)
  const heroTank = state === 'menu'
  for (const y of [-21, 10]) {
    box(ctx, -23, y, 46, 13, 5, '#392723')
    box(ctx, -23, y - 2, 46, 11, 4, '#54382c')
    if (heroTank) {
      ctx.save()
      ctx.beginPath()
      ctx.roundRect(-22, y - 1, 44, 9, 3)
      ctx.clip()
    }
    for (
      let i = -20 - (tank.treadOffset ?? 0);
      i <= (heroTank ? 23 : 19);
      i += 6
    ) {
      box(ctx, i, y, 4, 7, 1, '#93603f')
      box(ctx, i, y, 4, 1, 1, '#d69d69')
    }
    if (heroTank) ctx.restore()
  }
  if (heroTank) {
    box(ctx, -21, -20, 42, 36, 5, '#583222')
    box(ctx, -21, -21, 42, 35, 5, '#ab6537')
    box(ctx, -19, 11, 38, 2, 1, '#e9ac6e')
  }
  ctx.restore()
  for (const z of [3, 9]) {
    ctx.save()
    ctx.translate(0, -z)
    ctx.rotate(tank.angle)
    box(ctx, -20, -16, 40, 32, 6, color)
    if (z === 3) {
      box(ctx, -20, -16, 40, 32, 6, '#995932')
      box(ctx, -18, 11, 36, 2, 1, '#d7975f')
    } else {
      box(ctx, -20, -16, 40, 32, 6, '#f3be82')
      box(ctx, -19, -15, 38, 29, 5, color)
      box(ctx, -17, -15, 34, 2, 1, '#fff2ca96')
      box(ctx, -18, 10, 36, 5, 2, '#32084830')
      for (let i = -6; i <= 6; i += 4) box(ctx, -17, i, 6, 2, 1, ink)
      for (const y of [-12, 8]) box(ctx, 15, y, 5, 5, 2, '#fff5af')
    }
    ctx.restore()
  }
  ctx.translate(0, -12)
  ctx.save()
  ctx.rotate(tank.aim)
  const end = (tank.id === Unit.Flare ? 41 : 33) - tank.recoil * 7
  if (tank.id === Unit.Sprinkler) {
    for (let n = 0; n < 4; n++) {
      box(ctx, 0, -5, end, 10, 3, ink)
      box(ctx, 0, -4, end - 4, 7, 2, '#69d6fd')
      if (tank.locked) {
        box(ctx, end, -2, 98, 4, 2, '#7fefff9c')
        dot(ctx, end, 0, 5, white)
      }
      ctx.rotate(Math.PI / 2)
    }
  }
  if (
    tank.id === Unit.Hound ||
    (tank.id === Unit.Bastion && !tank.locked) ||
    tank.charging ||
    tank.shield
  ) {
    for (const [r, paint] of [
      [30, ink],
      [28, tank.id === Unit.Hound ? '#ffcf55' : color],
    ] as const) {
      ctx.beginPath()
      ctx.arc(0, 0, r, -1.3, 1.3)
      ctx.strokeStyle = paint
      ctx.lineWidth = 7
      ctx.stroke()
    }
  } else {
    box(ctx, 0, -5, end, 13, 3, '#77472e')
    box(ctx, 0, -6, end, 10, 2, '#db995e')
    box(ctx, 0, -5, end, 3, 1, '#ffe2aa')
    box(ctx, end - 12, -6, 5, 11, 1, color)
    box(ctx, end - 6, -7, 8, 14, 2, ink)
    box(ctx, end - 5, -5, 6, 4, 1, '#8393a4')
  }
  if (tank.locked) dot(ctx, end, 0, 4 + 3 * Math.sin(tank.cool * 40), white)
  ctx.restore()
  dot(ctx, 0, 3, 15, '#25213680')
  dot(ctx, 0, 0, 15, '#874d2a')
  dot(ctx, 0, -2, 15, '#c98b54')
  dot(ctx, 0, -5, 15, '#ffdb9d')
  dot(ctx, 0, -5, 13.7, color)
  for (const y of [-13, -9, -3, 2]) {
    ctx.beginPath()
    ctx.moveTo(-10, y)
    ctx.bezierCurveTo(-3, y - 2, 3, y + 2, 10, y)
    ctx.strokeStyle = '#5a301f38'
    ctx.lineWidth = 1
    ctx.stroke()
  }
  box(ctx, -6, -16, 10, 2, 1, '#fff5d982')
  if (tank === world.boss) {
    ring(ctx, 0, -5, 14, gold, 2)
    label(ctx, '♛', 0, -5, 22, ink)
  } else if (tank.id >= Unit.Ram) {
    ring(ctx, 0, -5, 14, '#ffe591', 2)
    const badge: Record<number, string> = {
      [Unit.Ram]: '»',
      [Unit.Bastion]: '◆',
      [Unit.Gecko]: '◈',
      [Unit.Tempest]: '✹',
      [Unit.Jack]: '➚',
      [Unit.Sprinkler]: '✿',
      [Unit.Mirage]: '✧',
      [Unit.Cinder]: '▲',
      [Unit.Anvil]: tank.hp === 2 ? 'Ⅱ' : 'Ⅰ',
      [Unit.Caldera]: '◎',
    }
    label(
      ctx,
      badge[tank.id] ?? '',
      0,
      -5,
      19,
      tank.id === Unit.Gecko ||
        tank.id === Unit.Mirage ||
        tank.id === Unit.Anvil
        ? ink
        : white,
    )
  } else if (!tank.id) star(ctx, 0, -4, 10, tank.slot === 1 ? ink : white)
  else if (tank.id === Unit.Mortar) {
    dot(ctx, 0, -5, 9, ink)
    dot(ctx, 0, -5, 5, '#10243d')
  } else {
    ctx.save()
    ctx.translate(0, -5)
    ctx.rotate(tank.aim)
    const count = tank.id === Unit.Hornet ? 3 : 1
    for (let n = 0; n < count; n++)
      box(ctx, -5, (n - (count - 1) / 2) * 5 - 2, 11, 3.5, 1.5, ink)
    ctx.restore()
  }
  ctx.restore()
}
