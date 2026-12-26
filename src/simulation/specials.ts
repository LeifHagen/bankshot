import type { Arena, Point, Rect, Tank, Emit } from "./model.js";
import { clamp, touches, distance, clearPath } from "./geometry.js";
import { types } from "./units.js";
import { launchShell, damage } from "./combat.js";
export const blastLife = 0.95;
export function markZone(
  g: Arena,
  t: Tank,
  emit: Emit,
  p = t.focus ?? g.player,
) {
  const lead = 0.32;
  const x = clamp(p.x + p.vx * lead, 25, g.width - 25),
    y = clamp(p.y + p.vy * lead, 25, g.height - 25);
  const target = [...g.walls, ...g.pits].some((w) => touches(x, y, 18, w))
    ? p
    : { x, y };
  g.zones.push({
    x: target.x,
    y: target.y,
    kind: "blast",
    radius: 65,
    delay: 1.2,
    life: blastLife,
    fromX: t.x,
    fromY: t.y - 17,
    color: types[t.id][1],
  });
  emit("lob", t.x, t.y, types[t.id][1]);
}
function blinkSpot(g: Arena, t: Tank) {
  const blocks = [...g.walls, ...g.pits];
  const p = t.focus ?? g.player;
  for (let i = 0; i < 16; i++) {
    const a = t.phase + g.time * 0.8 + i * 2.4;
    const point = { x: p.x + 330 * Math.cos(a), y: p.y + 330 * Math.sin(a) };
    if (
      distance(t, point) > 220 &&
      validSpot(g, point) &&
      clearPath(point, p, blocks, 5)
    )
      return point;
  }
}
function validSpot(g: Arena, p: Point) {
  return (
    p.x >= 25 &&
    p.y >= 25 &&
    p.x <= g.width - 25 &&
    p.y <= g.height - 25 &&
    ![...g.walls, ...g.pits].some((w) => touches(p.x, p.y, 23, w)) &&
    !g.tanks.some((t) => t.alive && distance(t, p) < (t.id ? 48 : 150))
  );
}
export function sprinkler(g: Arena, t: Tank, dt: number, emit: Emit) {
  t.locked = t.cool < 0.55;
  if (!t.locked) t.aim += dt * 0.65;
  if (t.cool > 0) return;
  for (let n = 0; n < 4; n++)
    launchShell(
      g,
      t,
      t.aim + (n * Math.PI) / 2,
      types[16][3],
      0,
      n === 0 ? emit : () => {},
    );
  t.aim += Math.PI / 8;
  t.burst = (t.burst + 1) % 3;
  t.cool = t.burst ? 0.36 : types[16][4];
}
export function specialTurn(g: Arena, t: Tank, dt: number, emit: Emit) {
  if (t.id === 17) {
    if ((t.mine -= dt) > 0) return;
    if (t.destination) {
      if (validSpot(g, t.destination)) {
        emit("ping", t.x, t.y, types[t.id][1]);
        t.x = t.destination.x;
        t.y = t.destination.y;
        t.locked = false;
        t.cool = 1;
        emit("ping", t.x, t.y, types[t.id][1]);
      }
      t.destination = null;
      t.mine = 3.1;
    } else {
      t.destination = blinkSpot(g, t);
      t.mine = 0.95;
    }
  } else if (t.id === 20 && (t.mine -= dt) <= 0) {
    markZone(g, t, emit);
    t.mine = 3.8;
  }
}
export function ventPhase(g: Arena, w: Rect) {
  return (g.time + (w.x + w.y) / 250) % 5;
}
export function updateZones(g: Arena, dt: number, emit: Emit) {
  if (g.chapter === 3)
    for (const p of g.players)
      if (
        p.alive &&
        g.terrain.some(
          (w) => ventPhase(g, w) >= 3.8 && touches(p.x, p.y, 10, w),
        )
      )
        damage(p, 1, emit);
  if (!g.zones.length) return;
  for (const z of g.zones) {
    if (z.delay > 0) {
      z.delay -= dt;
      if (z.delay <= 0 && z.kind === "blast")
        emit("eruption", z.x, z.y, "#ff822d");
      continue;
    }
    z.life -= dt;
    for (const p of g.players)
      if (p.alive && distance(p, z) < z.radius + 10) damage(p, 1, emit);
  }
  g.zones = g.zones.filter((z) => z.life > 0);
}
