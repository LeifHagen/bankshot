import { Chapter } from '../campaign/chapters.ts'
import type { Arena, Rect } from '../simulation/model.ts'
import { tileSize } from '../simulation/rules.ts'
import { box, dot } from './primitives.ts'
import { wildRuins, yard } from './themes/outdoors.ts'
export function landscape(ctx: CanvasRenderingContext2D, world: Arena) {
  const jungle = world.chapter === Chapter.WildRuins
  const theme = jungle ? wildRuins : yard
  const { width: w, height: h } = world
  box(ctx, -16, -10, w + 32, h + 33, 16, theme.edge)
  box(ctx, -16, -16, w + 32, h + 33, 16, theme.rim)
  box(ctx, -12, -13, w + 24, h + 24, 13, theme.trim)
  const light = ctx.createRadialGradient(
    w * 0.45,
    h * 0.35,
    50,
    w * 0.5,
    h * 0.5,
    w * 0.59,
  )
  light.addColorStop(0, theme.light)
  light.addColorStop(1, theme.shadow)
  box(ctx, 0, 0, w, h, 6, light)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, w, h)
  ctx.clip()
  let seed = 431 + world.index
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  if (jungle) {
    for (let x = 0; x < w; x += tileSize)
      for (let y = 0; y < h; y += tileSize) {
        if (rand() > 0.55) box(ctx, x + 1, y + 1, 48, 48, 7, '#bfdb9920')
        if (rand() > 0.91) {
          ctx.save()
          ctx.translate(x + 25, y + 25)
          ctx.rotate(Math.PI / 4)
          box(ctx, -13, -13, 26, 26, 2, '#17393026')
          box(ctx, -9, -9, 18, 18, 1, '#a9d48635')
          ctx.restore()
        }
      }
    for (let i = 0; i < 90; i++) {
      ctx.save()
      ctx.translate(rand() * w, rand() * h)
      ctx.rotate(rand() * 6.28)
      for (let n = 0; n < 6; n++) {
        ctx.rotate(1.047)
        ctx.beginPath()
        ctx.ellipse(0, 19, 7, 22, 0, 0, Math.PI * 2)
        ctx.fillStyle = '#123d382c'
        ctx.fill()
      }
      ctx.restore()
    }
  } else for (let i = 0; i < w; i += 100) box(ctx, i, 0, 50, h, 0, '#fffe9920')
  for (let n = 0; n < 850; n++) {
    const x = rand() * w,
      y = rand() * h
    box(ctx, x, y, 3 + rand() * 7, 2, 1, n % 2 ? '#eafa9e44' : '#19462726')
    if (n % 7 === 0) grass(ctx, x, y, theme.grass)
    if (n % 22 === 0) {
      for (const [a, b] of [
        [-3, 0],
        [3, 0],
        [0, -3],
        [0, 3],
      ] as const)
        dot(ctx, x + a, y + b, 2.6, theme.bloom)
      dot(ctx, x, y, 2, '#ffcd4b')
    }
  }
  if (jungle)
    for (let x = 5; x < w; x += 37)
      for (const y of [0, h]) {
        ctx.save()
        ctx.translate(x, y)
        ctx.scale(1, y ? -1 : 1)
        for (let n = -1; n <= 1; n++) {
          ctx.beginPath()
          ctx.ellipse(n * 9, 6, 7, 12 + rand() * 10, -n * 0.65, 0, Math.PI * 2)
          ctx.fillStyle = n ? '#195843' : '#33814f'
          ctx.fill()
        }
        ctx.restore()
      }
  for (const { x, y, width, height } of world.pits) {
    box(ctx, x, y, width, height, 12, '#dad494')
    box(ctx, x + 2, y + 2, width - 4, height - 4, 11, '#226879')
    box(ctx, x + 3, y + 8, width - 6, height - 11, 9, theme.water)
    for (let i = 0; i < (width * height) / 500; i++)
      box(
        ctx,
        x + 5 + rand() * (width - 26),
        y + 10 + rand() * (height - 16),
        8 + rand() * 9,
        2,
        1,
        '#edfff798',
      )
    dot(ctx, x + 16, y + 20, 9, '#83bf5d')
    dot(ctx, x + 23, y + 13, 4, '#fffac3')
  }
  for (const { x, y, width, height } of world.terrain) {
    box(ctx, x, y, width, height, 12, theme.terrain)
    if (jungle) {
      box(ctx, x + 3, y + 3, width - 6, height - 6, 9, '#e49d39')
      for (let i = x + 25; i < x + width; i += tileSize)
        for (let j = y + 25; j < y + height; j += tileSize) {
          ctx.strokeStyle = '#fff399'
          ctx.lineWidth = 6
          for (const k of [-6, 6]) {
            ctx.beginPath()
            ctx.moveTo(i - 10, j + k + 5)
            ctx.lineTo(i, j + k - 5)
            ctx.lineTo(i + 10, j + k + 5)
            ctx.stroke()
          }
        }
    } else
      for (let i = x + 8; i < x + width; i += 14)
        for (let j = y + 11; j < y + height; j += 13)
          grass(ctx, i + rand() * 4, j, rand() > 0.5 ? '#a6c954' : '#79b449')
  }
  ctx.restore()
}
function grass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string | CanvasGradient,
) {
  ctx.beginPath()
  ctx.moveTo(x - 4, y)
  ctx.lineTo(x - 7, y - 8)
  ctx.lineTo(x - 1, y - 4)
  ctx.lineTo(x, y - 12)
  ctx.lineTo(x + 2, y - 4)
  ctx.lineTo(x + 7, y - 9)
  ctx.lineTo(x + 4, y)
  ctx.fillStyle = color
  ctx.fill()
}
export function outdoorWall(
  ctx: CanvasRenderingContext2D,
  w: Rect & { crate?: boolean },
  jungle: boolean,
) {
  const { x, y, width, height } = w
  box(ctx, x + 6, y + 5, width + 4, height, 7, '#10362255')
  for (let i = x; i < x + width; i += tileSize)
    for (let j = y; j < y + height; j += tileSize) {
      if (jungle) {
        box(ctx, i, j - 15, 50, 65, 6, '#364c45')
        box(ctx, i + 1, j - 15, 48, 61, 6, '#667664')
        box(ctx, i + 1, j - 18, 48, 49, 6, '#e1dcac')
        box(ctx, i + 3, j - 14, 44, 44, 5, '#b5ba92')
        box(ctx, i + 8, j - 9, 34, 33, 3, '#8e9c7e')
        box(ctx, i + 10, j - 7, 30, 29, 3, '#c4c69a')
        ctx.save()
        ctx.translate(i + 25, j + 7)
        ctx.rotate(Math.PI / 4)
        box(ctx, -7, -7, 14, 14, 1, '#85916e')
        box(ctx, -4, -4, 8, 8, 1, '#d4d3a7')
        ctx.restore()
        grass(ctx, i + 6, j + 31, '#5a883b')
      } else {
        box(ctx, i, j - 10, 50, 60, 8, '#29503a')
        box(ctx, i + 1, j - 14, 48, 56, 8, '#497b3f')
        box(ctx, i + 1, j - 17, 48, 48, 8, '#75a83f')
        for (let k = 0; k < 9; k++) {
          const a = i + 10 + 15 * (k % 3),
            b = j - 7 + 14 * Math.floor(k / 3)
          dot(ctx, a, b + 3, 10, '#568b34')
          dot(ctx, a, b, 10, (i + j + k) % 3 ? '#78b143' : '#8fbf51')
          dot(ctx, a - 3, b - 4, 3, '#b5d86b')
        }
      }
    }
}
