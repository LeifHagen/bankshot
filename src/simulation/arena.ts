import {
  duoMaps,
  maps,
  trenches,
  chapterLength,
  chapters,
  fields,
} from "../campaign/index.js";
import type { Arena, Tank } from "./model.js";
import { unitHealth, bossIds, types } from "./units.js";
import { touches } from "./geometry.js";
export const magazineSize = 3,
  reloadTime = 1.65;
export function arena(
  index: number,
  enemySpeed = 1,
  cooperative = false,
): Arena {
  const mission = cooperative ? duoMaps[index] : null;
  const walls = mission?.walls ?? maps[index][1];
  const enemies = mission?.enemies ?? maps[index][2];
  const chapter = Math.floor(index / chapterLength);
  const { cols, rows } = chapters[chapter];
  const stage = index % chapterLength;
  const bossHP =
    stage === chapterLength - 1 ? unitHealth(bossIds[chapter], cooperative) : 0;
  const starts = mission?.spawns ?? [[0, 2, Math.floor(rows / 2)]];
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
    x: x * 50 + 25,
    y: y * 50 + 25,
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
  }));
  return {
    index,
    enemySpeed,
    chapter,
    width: cols * 50,
    height: rows * 50,
    mission,
    players: tanks.slice(0, starts.length),
    terrain: (mission?.terrain ?? fields.get(maps[index][0]) ?? []).map(
      ([x, y, w, h]) => ({
        x: x * 50,
        y: y * 50,
        width: w * 50,
        height: h * 50,
      }),
    ),
    tanks,
    player: tanks[0],
    boss: bossHP ? tanks[starts.length] : null,
    challenge: stage === chapterLength - 2,
    pits: (mission?.pits ?? trenches.get(maps[index][0]) ?? []).map(
      ([x, y, w, h]) => ({
        x: x * 50,
        y: y * 50,
        width: w * 50,
        height: h * 50,
      }),
    ),
    walls: walls.map(([x, y, w, h]) => ({
      x: x * 50,
      y: y * 50,
      width: Math.abs(w) * 50,
      height: h * 50,
      crate: w < 0,
    })),
    shotSerial: 0,
    shots: [],
    mines: [],
    tracks: [],
    zones: [],
    time: 0,
  };
}
export function canOccupy(g: Arena, t: Tank, x: number, y: number) {
  return (
    x >= t.radius &&
    x <= g.width - t.radius &&
    y >= t.radius &&
    y <= g.height - t.radius &&
    !g.walls.some((w) => touches(x, y, t.radius, w)) &&
    !g.pits.some((w) => touches(x, y, t.radius, w)) &&
    !g.tanks.some(
      (o) =>
        o !== t &&
        o.alive &&
        Math.hypot(x - o.x, y - o.y) < t.radius + o.radius + 1,
    )
  );
}
export function move(g: Arena, t: Tank, dx: number, dy: number, dt: number) {
  const modifier =
    g.chapter !== 3 && g.terrain.some((w) => touches(t.x, t.y, 1, w))
      ? g.chapter === 1
        ? 0.58
        : 1.55
      : 1;
  const speed =
    ((t.charging ? 530 : types[t.id][2]) *
      dt *
      modifier *
      (t.id ? g.enemySpeed : 1)) /
    Math.max(1, Math.hypot(dx, dy));
  const x = t.x,
    y = t.y;
  if (canOccupy(g, t, x + dx * speed, y)) t.x += dx * speed;
  if (canOccupy(g, t, t.x, y + dy * speed)) t.y += dy * speed;
  if (x === t.x && y === t.y) return;
  t.angle = Math.atan2(t.y - y, t.x - x);
  t.tread += Math.hypot(t.x - x, t.y - y);
  if (t.tread >= 8) {
    t.tread -= 8;
    g.tracks.push({ x: t.x, y: t.y, angle: t.angle, time: g.time });
  }
}
