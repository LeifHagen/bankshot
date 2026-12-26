import { at } from '../at.ts'
import { Chapter } from '../campaign/chapters.ts'
import {
  chapterLength,
  chapters,
  duoMaps,
  fields,
  maps,
  trenches,
} from '../campaign/index.ts'
import type { Spawn } from '../campaign/types.ts'
import { tileCenter, tileSize } from '../simulation/rules.ts'
import { touches } from './geometry.ts'
import type { Arena, Tank } from './model.ts'
import { unitHealth, units } from './units.ts'
export const magazineSize = 3,
  reloadTime = 1.65
export function arena(
  index: number,
  enemySpeed = 1,
  cooperative = false,
): Arena {
  const mission = cooperative ? at(duoMaps, index) : null
  const walls = mission?.walls ?? at(maps, index)[1]
  const enemies = mission?.enemies ?? at(maps, index)[2]
  const chapter = Math.floor(index / chapterLength)
  const { cols, rows } = at(chapters, chapter)
  const stage = index % chapterLength
  const bossHP =
    stage === chapterLength - 1 ? unitHealth(at(enemies, 0)[0], cooperative) : 0
  const starts: Spawn[] = mission?.spawns ?? [[0, 2, Math.floor(rows / 2)]]
  const tanks: Tank[] = [...starts, ...enemies].map(([id, x, y], i) => ({
    vx: 0,
    vy: 0,
    dx: 0,
    dy: 0,
    slot: id ? null : i,
    id,
    hp: unitHealth(id, cooperative),
    maxHp: unitHealth(id, cooperative),
    radius: id && bossHP ? 23 : 21,
    flash: 0,
    x: x * tileSize + tileCenter,
    y: y * tileSize + tileCenter,
    aim: (mission ? x >= cols / 2 : id) ? Math.PI : 0,
    angle: (mission ? x >= cols / 2 : id) ? Math.PI : 0,
    cool: id ? 0.92 + i * 0.29 : 0,
    ammo: magazineSize,
    reload: 0,
    dash: 0,
    dodge: 0,
    locked: false,
    phase: i * 2,
    mine: 1 + i * 0.35,
    tread: 0,
    alive: true,
    recoil: 0,
    burst: 0,
  }))
  return {
    index,
    enemySpeed,
    chapter,
    width: cols * tileSize,
    height: rows * tileSize,
    mission,
    players: tanks.slice(0, starts.length),
    terrain: (mission?.terrain ?? fields.get(at(maps, index)[0]) ?? []).map(
      ([x, y, w, h]) => ({
        x: x * tileSize,
        y: y * tileSize,
        width: w * tileSize,
        height: h * tileSize,
      }),
    ),
    tanks,
    player: at(tanks, 0),
    boss: bossHP ? at(tanks, starts.length) : null,
    challenge: stage === chapterLength - 2,
    pits: (mission?.pits ?? trenches.get(at(maps, index)[0]) ?? []).map(
      ([x, y, w, h]) => ({
        x: x * tileSize,
        y: y * tileSize,
        width: w * tileSize,
        height: h * tileSize,
      }),
    ),
    walls: walls.map(([x, y, w, h]) => ({
      x: x * tileSize,
      y: y * tileSize,
      width: Math.abs(w) * tileSize,
      height: h * tileSize,
      crate: w < 0,
    })),
    shotSerial: 0,
    shots: [],
    mines: [],
    tracks: [],
    zones: [],
    time: 0,
  }
}
export function canOccupy(world: Arena, tank: Tank, x: number, y: number) {
  return (
    x >= tank.radius &&
    x <= world.width - tank.radius &&
    y >= tank.radius &&
    y <= world.height - tank.radius &&
    !world.walls.some((w) => touches(x, y, tank.radius, w)) &&
    !world.pits.some((w) => touches(x, y, tank.radius, w)) &&
    !world.tanks.some(
      (o) =>
        o !== tank &&
        o.alive &&
        Math.hypot(x - o.x, y - o.y) < tank.radius + o.radius + 1,
    )
  )
}
export function move(
  world: Arena,
  tank: Tank,
  dx: number,
  dy: number,
  dt: number,
) {
  const modifier =
    world.chapter !== Chapter.EmberRift &&
    world.terrain.some((w) => touches(tank.x, tank.y, 1, w))
      ? world.chapter === Chapter.Yard
        ? 0.58
        : 1.55
      : 1
  const speed =
    ((tank.charging ? 530 : units[tank.id].speed) *
      dt *
      modifier *
      (tank.id ? world.enemySpeed : 1)) /
    Math.max(1, Math.hypot(dx, dy))
  const x = tank.x,
    y = tank.y
  if (canOccupy(world, tank, x + dx * speed, y)) tank.x += dx * speed
  if (canOccupy(world, tank, tank.x, y + dy * speed)) tank.y += dy * speed
  if (x === tank.x && y === tank.y) return
  tank.angle = Math.atan2(tank.y - y, tank.x - x)
  tank.tread += Math.hypot(tank.x - x, tank.y - y)
  if (tank.tread >= 8) {
    tank.tread -= 8
    world.tracks.push({
      x: tank.x,
      y: tank.y,
      angle: tank.angle,
      time: world.time,
    })
  }
}
