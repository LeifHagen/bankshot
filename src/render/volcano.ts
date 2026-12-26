import { Chapter } from '../campaign/chapters.ts'
import { touches } from '../simulation/geometry.ts'
import type { Arena, Rect } from '../simulation/model.ts'
import { tileSize } from '../simulation/rules.ts'
import { blastLife, ventPhase } from '../simulation/specials.ts'
import { units } from '../simulation/units.ts'
import { white } from './palette.ts'
import { box, dot, label, ring } from './primitives.ts'
import { emberRift } from './themes/emberRift.ts'
export function basalt(ctx: CanvasRenderingContext2D, world: Arena) {
  const { width: w, height: h } = world
  box(ctx, -15, -10, w + 30, h + 32, 17, emberRift.edge)
  box(ctx, -15, -15, w + 30, h + 30, 17, emberRift.rim)
  box(ctx, -10, -10, w + 20, h + 20, 12, emberRift.trim)
  const light = ctx.createRadialGradient(
    w / 2,
    h / 2,
    30,
    w / 2,
    h / 2,
    w * 0.6,
  )
  light.addColorStop(0, emberRift.light)
  light.addColorStop(0.72, emberRift.middle)
  light.addColorStop(1, emberRift.shadow)
  box(ctx, 0, 0, w, h, 8, light)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  let seed = 31 + world.index
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let y = 0; y < h + 80; y += 64)
    for (let x = 0; x < w + 84; x += 74) {
      const cx = x + ((y / 64) % 2) * 37
      ctx.beginPath()
      for (let i = 0; i < 6; i++)
        ctx.lineTo(
          cx + 41 * Math.sin((i * Math.PI) / 3),
          y + 41 * Math.cos((i * Math.PI) / 3),
        )
      ctx.closePath()
      ctx.fillStyle = rand() > 0.5 ? '#ffdbc30d' : '#231b2e14'
      ctx.fill()
      if (rand() < 0.13) {
        ctx.strokeStyle = '#ff935039'
        ctx.lineWidth = 1.6
        ctx.stroke()
      }
    }
  for (let n = 0; n < 640; n++)
    dot(
      ctx,
      rand() * w,
      rand() * h,
      rand() * 2,
      n % 6 ? '#281a3330' : '#ffd287ac',
    )
  for (const { x, y, width, height } of world.pits) {
    box(ctx, x, y, width, height, 9, '#352231')
    box(ctx, x + 3, y + 3, width - 6, height - 6, 7, emberRift.glow)
    box(ctx, x + 6, y + 6, width - 12, height - 12, 6, emberRift.lava)
    for (let k = 0; k < (width * height) / 200; k++) {
      const a = x + 12 + rand() * (width - 24),
        b = y + 12 + rand() * (height - 24)
      dot(ctx, a, b, 3 + rand() * 6, k % 4 ? '#e73416a6' : '#ffb622')
      if (k % 4 === 0) dot(ctx, a - 1, b - 2, 2, '#fff487')
    }
  }
  ctx.restore()
}
export function basaltWall(
  ctx: CanvasRenderingContext2D,
  w: Rect & { crate?: boolean },
) {
  box(ctx, w.x + 7, w.y + 6, w.width, w.height, 6, '#160f28aa')
  for (let x = w.x; x < w.x + w.width; x += tileSize)
    for (let y = w.y; y < w.y + w.height; y += tileSize) {
      box(ctx, x, y - 13, 50, 63, 7, '#21172c')
      box(ctx, x + 2, y - 13, 46, 55, 6, '#43314c')
      box(ctx, x + 1, y - 19, 48, 50, 6, '#b5989c')
      box(ctx, x + 3, y - 15, 44, 44, 5, '#65546d')
      box(ctx, x + 5, y - 12, 40, 36, 4, '#392f4e')
      ctx.beginPath()
      ctx.moveTo(x + 6, y + 11)
      ctx.lineTo(x + 21, y + 4)
      ctx.lineTo(x + 27, y + 10)
      ctx.lineTo(x + 44, y - 5)
      ctx.strokeStyle = '#ff6f32'
      ctx.lineWidth = 2
      ctx.stroke()
    }
}
export function eruptionArc(
  ctx: CanvasRenderingContext2D,
  z: Extract<Arena['zones'][number], { kind: 'blast' }>,
) {
  const progress = 1 - z.delay / 1.2
  const arc = Math.min(120, Math.max(24, Math.min(z.fromY, z.y) - 16))
  const point = (u: number): [number, number] => [
    z.fromX + (z.x - z.fromX) * u,
    z.fromY + (z.y - z.fromY) * u - 4 * arc * u * (1 - u),
  ]
  ring(ctx, z.fromX, z.fromY, 25 + progress * 14, z.color, 4)
  for (let i = 0; i <= 40; i++) {
    const [x, y] = point(i / 40)
    dot(ctx, x, y, 2.3, i / 40 < progress ? z.color : '#ffefa59c')
  }
  for (let i = 7; i >= 0; i--) {
    const [x, y] = point(Math.max(0, progress - i * 0.012))
    dot(ctx, x, y, 10 - i, i ? z.color : '#ff6b20')
    if (!i) dot(ctx, x, y, 6, '#fff7a0')
  }
}
function eruptionGround(
  ctx: CanvasRenderingContext2D,
  world: Arena,
  z: Extract<Arena['zones'][number], { kind: 'blast' }>,
) {
  const { x, y, radius: r } = z
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, world.width, world.height)
  ctx.clip()
  for (const w of [...world.pits, ...world.walls]) {
    if (!touches(x, y, r + 6, w)) continue
    ctx.beginPath()
    ctx.rect(0, 0, world.width, world.height)
    ctx.rect(w.x, w.y, w.width, w.height)
    ctx.clip('evenodd')
  }
  if (z.delay > 0) {
    ring(ctx, x, y, r, z.color, 4)
    ring(ctx, x, y, (r * z.delay) / 1.2, '#ffb635')
    label(ctx, '!', x, y, 25, white)
  } else {
    // Vents are walkable. Keep the danger outline but let the glow show through the slots.
    ring(ctx, x, y, r - 2, '#ffba39', 4)
    for (const w of world.terrain) {
      if (!touches(x, y, r, w)) continue
      ctx.beginPath()
      ctx.rect(0, 0, world.width, world.height)
      if (ventPhase(world, w) >= 2.7)
        ctx.roundRect(w.x, w.y, w.width, w.height, 8)
      else
        for (let bar = w.x + 6; bar < w.x + w.width; bar += 12)
          ctx.roundRect(bar, w.y + 6, 6, w.height - 12, 3)
      ctx.clip('evenodd')
    }
    ctx.translate(x, y)
    const age = blastLife - z.life,
      shock = Math.min(1, age / 0.26),
      heat = z.life / blastLife
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
    glow.addColorStop(0, `rgb(255 ${150 + 95 * heat} ${40 + 128 * heat})`)
    glow.addColorStop(0.36, '#ff6317')
    glow.addColorStop(0.78, '#a3261a')
    glow.addColorStop(1, '#401a30')
    dot(ctx, 0, 0, r - 4, glow)
    for (let i = 0; i < 13; i++) {
      ctx.rotate((Math.PI * 2) / 13)
      const reach = r * (0.64 + 0.23 * Math.sin(i * 7))
      ctx.beginPath()
      ctx.moveTo(8, 0)
      ctx.lineTo(23, 4)
      ctx.lineTo(reach * 0.75, -3)
      ctx.lineTo(reach, 1)
      ctx.lineWidth = 1 + heat * 3
      ctx.strokeStyle = '#ffce4b'
      ctx.stroke()
    }
    if (shock < 1) {
      ctx.globalAlpha = 1 - shock
      dot(ctx, 0, 0, r * 0.78 * (1 - shock), '#fffde0')
      ring(ctx, 0, 0, (r - 8) * (1 - (1 - shock) ** 3), '#fffacd', 10)
    }
    const flight = Math.min(1, age / 0.52)
    if (flight < 1) {
      ctx.globalAlpha = Math.min(1, flight * 12) * (1 - flight * flight)
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4,
          d =
            (r - 6) * (1 - (1 - flight) ** 2) * (0.76 + 0.22 * Math.cos(i * 4))
        const px = Math.cos(a) * d,
          py = Math.sin(a) * d * 0.75 - 16 * Math.sin(Math.PI * flight)
        const size = 2 + (i % 4)
        dot(ctx, px, py, size, '#532037')
        dot(ctx, px, py - 1, size * 0.72, i % 2 ? '#fff9bc' : '#ff9621')
      }
    }
  }
  ctx.restore()
}
export function hazards(ctx: CanvasRenderingContext2D, world: Arena) {
  if (world.chapter === Chapter.EmberRift)
    for (const w of world.terrain) {
      const phase = ventPhase(world, w),
        hot = phase >= 3.8,
        warn = phase >= 2.7
      box(
        ctx,
        w.x,
        w.y,
        w.width,
        w.height,
        8,
        hot ? '#ff3611' : warn ? '#ffb933' : '#31263c',
      )
      for (let x = w.x + 6; x < w.x + w.width; x += 12)
        box(
          ctx,
          x,
          w.y + 6,
          6,
          w.height - 12,
          3,
          hot ? '#ffbd32' : warn ? '#914226' : '#73556a',
        )
      if (warn)
        label(
          ctx,
          hot ? '▲' : '!',
          w.x + w.width / 2,
          w.y + w.height / 2,
          30,
          white,
        )
    }
  for (const z of world.zones) {
    const { x, y, radius: r } = z
    if (z.kind === 'ember') {
      if (z.delay > 0) continue
      const size = Math.min(1, z.life * 2)
      dot(ctx, x, y, r * size, '#ff421a')
      dot(ctx, x, y - 2, 7 * size, '#ffab21')
      dot(
        ctx,
        x,
        y - 4 + Math.sin(world.time * 17 + x) * 3,
        4 * size,
        '#fff8ac',
      )
    } else eruptionGround(ctx, world, z)
  }
  for (const tank of world.tanks)
    if (tank.alive && tank.destination) {
      const { x, y } = tank.destination
      ring(ctx, x, y, 30, units[tank.id].color, 4)
      ring(ctx, x, y, tank.mine * 30, white)
      label(ctx, '✧', x, y, 24, white)
    }
}
