import { at } from '../at.ts'
import { Chapter } from '../campaign/chapters.ts'
import { chapterLength, chapters } from '../campaign/index.ts'
import { magazineSize, reloadTime } from '../simulation/arena.ts'
import { flightTime } from '../simulation/enemies.ts'
import { touches } from '../simulation/geometry.ts'
import type { Arena, Rect, Tank } from '../simulation/model.ts'
import { tileCenter, tileSize, trackLifetime } from '../simulation/rules.ts'
import { units } from '../simulation/units.ts'
import { landscape, outdoorWall } from './outdoors.ts'
import { friendlyShell, ink, white } from './palette.ts'
import { box, dot, label, ring } from './primitives.ts'
import { canvas, context, projection, scenery, screen } from './surface.ts'
import { drawTank, wreck } from './tank.ts'
import { toyBox } from './themes/toyBox.ts'
import type { Particle, State } from './types.ts'
import { basalt, basaltWall, eruptionArc, hazards } from './volcano.ts'
function stud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient,
) {
  dot(ctx, x, y + 3, r, '#42233440')
  dot(ctx, x, y, r, color)
  box(ctx, x - r * 0.55, y - r * 0.65, r, 2, 1, '#ffffff85')
}
let backdrop: Arena | null = null
function ensureScenery(world: Arena) {
  if (backdrop !== world) {
    tabletop(world)
    backdrop = world
  }
}
function maple(ctx: CanvasRenderingContext2D) {
  const shades = ['#efd2ab', '#f3d8b4', '#f0cfaa', '#f6dcb9', '#f2d3ac']
  let seed = 173
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let row = 0; row < 7; row++) {
    const y = (row * 550) / 7,
      h = 550 / 7
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, y, 1000, h)
    ctx.clip()
    box(ctx, 0, y, 1000, h + 1, 0, at(shades, row % shades.length))
    const knot = 80 + random() * 840,
      center = y + 22 + random() * 32
    for (let line = 0; line < 66; line++) {
      const base = y + random() * h,
        start = random() * 1250 - 300,
        length = 70 + random() * 510
      const phase = random() * 6,
        offset = base - center
      ctx.beginPath()
      for (let x = start; x < start + length; x += 5) {
        const bend =
          Math.sign(offset) *
          9 *
          Math.exp(-(((x - knot) / 76) ** 2) - Math.abs(offset) / 16)
        ctx.lineTo(
          x,
          base +
            bend +
            1.7 * Math.sin(x / 75 + row) +
            0.8 * Math.sin(x / 33 + phase),
        )
      }
      ctx.lineWidth = 0.4 + random() * 1.35
      ctx.strokeStyle = line % 3 ? '#a0623020' : '#fff6d944'
      ctx.stroke()
    }
    for (let r = 1; r <= 3; r++) {
      ctx.beginPath()
      ctx.ellipse(knot, center, 10 * r, 2.5 * r, 0, 0, Math.PI * 2)
      ctx.strokeStyle = '#a464342c'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    box(ctx, 0, y, 1000, 1.4, 0, '#92542a49')
    box(ctx, 0, y + 1.4, 1000, 1, 0, '#fff7d980')
    ctx.restore()
  }
  const light = ctx.createRadialGradient(430, 185, 35, 500, 265, 578)
  light.addColorStop(0, toyBox.light)
  light.addColorStop(1, toyBox.shadow)
  box(ctx, 0, 0, 1000, 550, 5, light)
}
function tabletop(world: Arena) {
  const ctx = context(scenery)
  ctx.resetTransform()
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.setTransform(projection)
  if (world.chapter) {
    if (world.chapter === Chapter.EmberRift) basalt(ctx, world)
    else landscape(ctx, world)

    return
  }
  box(ctx, -15, -8, 1030, 578, 19, toyBox.edge)
  box(ctx, -15, -13, 1030, 577, 19, toyBox.rim)
  box(ctx, -15, -16, 1030, 577, 19, toyBox.trim)
  box(ctx, -13, -13, 1026, 573, 17, '#f4d5ae')
  box(ctx, -4, -6, 1008, 560, 10, '#b48d78')
  maple(ctx)
  for (const x of [12, 988])
    for (const y of [12, 538]) stud(ctx, x, y, 6, '#fff1b7')
  for (const { x, y, width: w, height: h } of world.pits) {
    box(ctx, x, y, w, h + 2, 9, '#fff9da99')
    box(ctx, x, y, w, h, 8, toyBox.pit)
    box(ctx, x + 3, y + 3, w - 6, h - 9, 6, '#55627b')
    box(ctx, x + 5, y + 4, w - 10, h - 20, 5, '#414d66')
    for (let i = 8; i < w - 6; i += 13)
      box(ctx, x + i, y + h - 6, 7, 3, 1, '#ffc564')
  }
}
export function wall(
  ctx: CanvasRenderingContext2D,
  w: Rect & { crate?: boolean },
) {
  const { x, y, width, height, crate } = w
  box(ctx, x + 7, y + 6, width + 4, height, 8, '#46344c32')
  box(ctx, x + 2, y + 2, width + 1, height, 7, '#46344c38')
  for (let i = x; i < x + width; i += tileSize)
    for (let j = y; j < y + height; j += tileSize) {
      const top = crate ? '#ffb597' : '#ffe4bd'
      box(ctx, i, j - 15, 50, 65, 6, crate ? '#ba6f5c' : '#bc8769')
      box(ctx, i + 1, j - 15, 48, 62, 5, crate ? '#df8876' : '#e3b08a')
      box(ctx, i + 2, j - 14, 4, 59, 2, '#fff5c539')
      box(ctx, i, j - 18, 50, 51, 6, crate ? '#e79177' : '#efbf96')
      box(ctx, i + 1, j - 19, 48, 49, 6, crate ? '#ffcb77' : '#fff2c4')
      box(ctx, i + 2, j - 16, 46, 45, 5, top)
      if (crate) {
        ctx.save()
        ctx.translate(i + 25, j + 6)
        ctx.rotate(Math.PI / 4)
        for (let k = 0; k < 2; k++) {
          box(ctx, -23, -3, 46, 7, 2, '#ab4228')
          box(ctx, -23, -4, 46, 4, 2, '#ffcf78')
          ctx.rotate(Math.PI / 2)
        }
        ctx.restore()
      } else {
        for (let n = 0; n < 3; n++)
          box(
            ctx,
            i + 6 + n * 4,
            j - 8 + n * 12,
            20 + n * 3,
            1.5,
            1,
            '#ce753122',
          )
        const offset = ((i + j * 2) / 50) % 3
        for (const grainY of [-10, 0, 15]) {
          ctx.beginPath()
          ctx.moveTo(i + 5, j + grainY)
          ctx.bezierCurveTo(
            i + 19,
            j + grainY + offset * 3,
            i + 31,
            j + grainY - 4,
            i + 45,
            j + grainY + 2,
          )
          ctx.strokeStyle = '#b6703438'
          ctx.lineWidth = 1
          ctx.stroke()
        }
      }
    }
}
function treads(ctx: CanvasRenderingContext2D, world: Arena) {
  ctx.save()
  ctx.fillStyle = '#263543'
  for (const mark of world.tracks) {
    ctx.save()
    ctx.translate(mark.x, mark.y)
    ctx.rotate(mark.angle)
    ctx.globalAlpha = 0.17 * (1 - (world.time - mark.time) / trackLifetime)
    ctx.fillRect(-2, -19, 4, 8)
    ctx.fillRect(-2, 11, 4, 8)
    ctx.restore()
  }
  ctx.restore()
}
function ammunition(ctx: CanvasRenderingContext2D, world: Arena, tank: Tank) {
  if (tank.alive) {
    const y =
      tank.y > world.height - 44 ||
      world.walls.some((w) => touches(tank.x, tank.y + 35, 18, w))
        ? -48
        : 29
    ctx.save()
    ctx.translate(tank.x, tank.y)
    box(ctx, -22, y, 44, 10, 4, ink)
    for (let i = 0; i < magazineSize; i++)
      box(ctx, -18 + i * 13, y + 2, 10, 6, 2, i < tank.ammo ? white : '#476473')
    if (tank.reload > 0)
      box(ctx, -19, y + 9, 38 * (1 - tank.reload / reloadTime), 3, 1, '#ffbc46')
    ctx.restore()
  }
}
function trap(
  ctx: CanvasRenderingContext2D,
  m: Arena['mines'][number],
  time: number,
) {
  let { x, y } = m
  if (m.flight !== undefined && m.flight > 0) {
    const u = m.flight / flightTime
    dot(ctx, x, y, 65, '#ff45301c')
    ring(ctx, x, y, 65, '#ce4538', 2)
    ring(ctx, x, y, 65 * u, '#fff1bc', 3)
    label(ctx, '!', x, y, 28, '#bd3d30')
    x += ((m.fromX ?? x) - x) * u
    y += ((m.fromY ?? y) - y) * u
    dot(ctx, x, y, 11, '#28354a44')
    y -= Math.sin(u * Math.PI) * 90
  } else if (m.life < 0.7) ring(ctx, x, y, 110, '#e74836', 3)
  dot(ctx, x, y, 14, ink)
  dot(ctx, x, y - 4, 12, m.owner.slot === 1 ? white : units[m.owner.id].color)
  dot(ctx, x, y - 5, 8, ink)
  dot(ctx, x, y - 6, 5, time % 0.35 < 0.18 ? '#ff6445' : white)
}
function drawActors(ctx: CanvasRenderingContext2D, world: Arena, state: State) {
  const items = []
  for (const w of world.walls) {
    for (let y = w.y; y < w.y + w.height; y += tileSize)
      items.push({ ...w, y, height: tileSize, depth: y + tileCenter })
  }
  for (const tank of world.tanks)
    if (tank.alive) items.push({ depth: tank.y, tank })
  for (const item of items.sort((a, b) => a.depth - b.depth)) {
    if (item.tank) drawTank(ctx, item.tank, world, state)
    else if (world.chapter === Chapter.EmberRift && !item.crate)
      basaltWall(ctx, item)
    else if (world.chapter && !item.crate)
      outdoorWall(ctx, item, world.chapter === Chapter.WildRuins)
    else wall(ctx, item)
  }
}
export function draw(
  world: Arena,
  state: State,
  particles: Particle[],
  arenaSource: Arena,
  online: boolean,
  guest: boolean,
  levels: number,
) {
  beginFrame(arenaSource)
  const ctx = screen
  treads(ctx, world)
  for (const tank of world.tanks)
    if (!tank.alive) wreck(ctx, tank, tank === world.boss)
  hazards(ctx, world)
  for (const m of world.mines)
    if (!(m.flight !== undefined && m.flight > 0)) trap(ctx, m, world.time)
  drawActors(ctx, world, state)
  for (const tank of world.players) ammunition(ctx, world, tank)
  for (const z of world.zones)
    if (z.kind === 'blast' && z.delay > 0) eruptionArc(ctx, z)
  if (state === 'ready' && 'discovery' in world && world.discovery) {
    const foe = at(world.tanks, world.players.length)
    ctx.save()
    ctx.setLineDash([12, 6])
    ring(
      ctx,
      foe.x,
      foe.y - 6,
      42 + 3 * Math.sin(performance.now() * 0.005),
      units[foe.id].color,
      4,
    )
    ctx.restore()
  }
  for (const m of world.mines)
    if (m.flight !== undefined && m.flight > 0) trap(ctx, m, world.time)
  for (const shell of world.shots) {
    dot(ctx, shell.x + 3, shell.y + 3, 6, '#34294540')
    for (let i = 4; i > 0; i--)
      dot(
        ctx,
        shell.x - shell.dx * i * 0.012,
        shell.y - 9 - shell.dy * i * 0.012,
        6 - i,
        '#fff9',
      )
    dot(ctx, shell.x, shell.y - 9, 7, ink)
    dot(
      ctx,
      shell.x,
      shell.y - 9,
      5,
      shell.owner.id ? units[shell.owner.id].color : friendlyShell,
    )
    dot(ctx, shell.x, shell.y - 10, 3, white)
  }
  for (const f of particles) dot(ctx, f.x, f.y - 9, f.life * f.size, f.color)
  if (state === 'ready') {
    for (const tank of world.players) {
      const { x, y } = tank
      const tag = y < 85 ? y - 61 : y - 79
      box(ctx, x - 25, tag, 50, 23, 6, white)
      label(
        ctx,
        online
          ? tank.slot === Number(guest)
            ? 'YOU'
            : tank.slot
              ? 'P2'
              : 'P1'
          : tank.slot
            ? 'CPU'
            : 'YOU',
        x,
        tag + 12,
        14,
        ink,
        true,
      )
      label(ctx, '▼', x, tag + 24, 12, white)
    }
    const x = world.mission ? world.width / 2 : world.player.x,
      y = world.mission ? world.height - 48 : world.player.y + 52
    box(ctx, x - 107, y, 214, 34, 17, '#122b3dea')
    label(ctx, 'Move or click to start', x, y + 17, 14, white, true)
  } else if (state !== 'playing' && state !== 'menu') {
    const last = state === 'won' && world.index === levels - 1
    const finish = state === 'won' && (world.index + 1) % chapterLength === 0
    box(ctx, 0, 0, world.width, world.height, 5, '#10223280')
    ctx.save()
    ctx.translate(world.width / 2 - 500, world.height / 2 - 275)
    box(ctx, 295, 201, 410, 158, 17, ink)
    box(ctx, 295, 194, 410, 158, 17, white)
    label(
      ctx,
      last
        ? 'Campaign clear!'
        : finish
          ? 'Chapter clear!'
          : { paused: 'Paused', lost: 'Tank down!', won: 'Arena clear!' }[
              state
            ],
      500,
      246,
      36,
      ink,
    )
    label(
      ctx,
      guest
        ? 'Waiting for host'
        : 'Click to ' +
            (last
              ? 'return home'
              : finish
                ? `enter ${at(chapters, world.chapter + 1).name}`
                : { paused: 'resume', lost: 'retry', won: 'continue' }[state]),
      500,
      304,
      18,
      ink,
      true,
    )
    ctx.restore()
  }
}

export function invalidateScenery() {
  backdrop = null
}

export function beginFrame(source: Arena) {
  ensureScenery(source)
  const ctx = screen
  ctx.resetTransform()
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(scenery, 0, 0)
  ctx.setTransform(projection)
  return ctx
}
