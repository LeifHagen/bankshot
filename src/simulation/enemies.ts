import type { Arena, Point, Tank, Emit } from "./model.js";
import { distance, clearPath, touches, clamp } from "./geometry.js";
import { damage, shoot } from "./combat.js";
import { move } from "./arena.js";
import { types } from "./units.js";
import { sprinkler, specialTurn } from "./specials.js";
export function geckoHidden(g: Pick<Arena, "players">, t: Tank) {
  return (
    t.id === 10 &&
    !t.locked &&
    !t.recoil &&
    !g.players.some((p) => p.alive && distance(t, p) <= 85)
  );
}
export function chooseTarget(g: Arena, t: Tank) {
  if (
    t.focus?.alive &&
    (t.locked || t.charging || (t.reevaluate ?? 0) > g.time)
  )
    return;
  let best = Infinity;
  for (const p of g.players) {
    if (!p.alive) continue;
    const cost =
      distance(t, p) +
      (clearPath(t, p, g.walls, 5) ? 0 : 300) -
      (t.focus === p ? 80 : 0);
    if (cost < best) {
      best = cost;
      t.focus = p;
    }
  }
  t.reevaluate = g.time + 0.22;
}
export function ramContact(g: Arena, t: Tank, reach: number, emit: Emit) {
  for (const p of g.players)
    if (p.alive && distance(p, t) < reach) damage(p, 1, emit);
}
// Search from the target so the first visible tile gives the pursuer a shortcut.
function waypoint(g: Arena, t: Tank, p = t.focus ?? g.player) {
  const blocks = [
    ...g.walls,
    ...g.pits,
    ...g.tanks
      .filter((o) => o.id && o !== t && o !== p && o.alive)
      .map((o) => ({ x: o.x - 22, y: o.y - 22, width: 44, height: 44 })),
  ];
  const clearance = t.radius - 0.01;
  if (clearPath(t, p, blocks, clearance)) return p;
  const queue = [
    { x: Math.floor(p.x / 50) * 50 + 25, y: Math.floor(p.y / 50) * 50 + 25 },
  ];
  const seen = new Set();
  for (const point of queue) {
    if (clearPath(t, point, blocks, clearance)) return point;
    for (const [dx, dy] of [
      [50, 0],
      [-50, 0],
      [0, 50],
      [0, -50],
    ]) {
      const x = point.x + dx,
        y = point.y + dy,
        key = y * g.width + x;
      if (x < 0 || x > g.width || y < 0 || y > g.height || seen.has(key))
        continue;
      seen.add(key);
      if (!blocks.some((w) => touches(x, y, clearance, w)))
        queue.push({ x, y });
    }
  }
  return p;
}
export function bankAngle(g: Arena, t: Tank) {
  const p = t.focus ?? g.player;
  // Reflect the target across each rail and check both legs of the shot.

  const rails: [keyof Point, number][] = [
    ["y", 5],
    ["y", g.height - 5],
    ["x", 5],
    ["x", g.width - 5],
  ];
  for (const [axis, edge] of rails) {
    const mirror = { x: p.x, y: p.y };
    mirror[axis] = 2 * edge - p[axis];
    const k = (edge - t[axis]) / (mirror[axis] - t[axis]);
    const rail = {
      x: t.x + k * (mirror.x - t.x),
      y: t.y + k * (mirror.y - t.y),
    };
    if (clearPath(t, rail, g.walls, 6) && clearPath(rail, p, g.walls, 6))
      return Math.atan2(rail.y - t.y, rail.x - t.x);
  }
}
function dodge(g: Arena, t: Tank, dt: number) {
  t.dodge -= dt;
  if (t.dodge <= 0) {
    for (const s of g.shots) {
      if (s.owner.id) continue;
      const x = t.x - s.x,
        y = t.y - s.y,
        speed = Math.hypot(s.dx, s.dy);
      const along = (x * s.dx + y * s.dy) / speed,
        offset = (y * s.dx - x * s.dy) / speed;
      if (along < 0 || along > 190 || Math.abs(offset) > 34) continue;
      const side = offset >= 0 ? 1 : -1;
      t.dx = (-side * s.dy) / speed;
      t.dy = (side * s.dx) / speed;
      const dest = { x: t.x + t.dx * 75, y: t.y + t.dy * 75 };
      if (
        dest.x < 21 ||
        dest.x > g.width - 21 ||
        dest.y < 21 ||
        dest.y > g.height - 21 ||
        !clearPath(t, dest, [...g.pits, ...g.walls], 21)
      ) {
        t.dx *= -1;
        t.dy *= -1;
      }
      t.dash = 0.26;
      t.dodge = 1.65;
      break;
    }
  }
  if (t.dash > 0) {
    move(g, t, t.dx, t.dy, dt);
    t.dash -= dt;
  }
}
export const flightTime = 1.05;
export function lob(g: Arena, t: Tank, emit: Emit) {
  const p = t.focus ?? g.player;
  const blocks = [...g.walls, ...g.pits];
  for (const lead of [0.7, 0.45, 0.2, 0]) {
    const x = clamp(p.x + p.vx * lead, 16, g.width - 16),
      y = clamp(p.y + p.vy * lead, 16, g.height - 16);
    if (blocks.some((w) => touches(x, y, 15, w))) continue;
    g.mines.push({
      x,
      y,
      fromX: t.x,
      fromY: t.y,
      flight: flightTime,
      owner: t,
      life: 5,
      arm: 0.18,
    });
    emit("lob", t.x, t.y, types[5][1]);
    break;
  }
}
export function pursue(g: Arena, t: Tank, dt: number) {
  if (!t.target || g.time >= (t.repath ?? 0) || distance(t, t.target) < 3) {
    t.target = waypoint(g, t);
    t.repath = g.time + 0.12;
  }
  const heading = Math.atan2(t.target.y - t.y, t.target.x - t.x);
  if (t.id !== 14) t.aim = heading;
  move(g, t, Math.cos(heading), Math.sin(heading), dt);
}
export function enemyTurn(g: Arena, t: Tank, dt: number, emit: Emit) {
  const p = t.focus ?? g.player,
    phase = g.time + t.phase;
  if (t.id === 8) {
    if (t.charging) {
      const before = { x: t.x, y: t.y };
      move(g, t, Math.cos(t.aim), Math.sin(t.aim), dt);
      ramContact(g, t, 49, emit);
      if (t.cool <= 0 || distance(t, before) < 0.5) {
        t.charging = false;
        t.cool = 1.35;
        emit("ping", t.x, t.y, types[8][1]);
      }
      return;
    }
    if (t.locked) {
      if (t.cool <= 0) {
        t.locked = false;
        t.charging = true;
        t.cool = 0.85;
      }
      return;
    }
    if (t.cool <= 0 && clearPath(t, p, [...g.walls, ...g.pits], 21)) {
      t.aim = Math.atan2(p.y - t.y, p.x - t.x);
      t.locked = true;
      t.cool = 0.55;
      return;
    }
  }
  if (
    t.id === 7 ||
    t.id === 8 ||
    (t.id === 10 && !t.locked && distance(p, t) > 260)
  ) {
    pursue(g, t, dt);
    if (t.id !== 10) ramContact(g, t, 47, emit);
    if (t.id !== 10) return;
  }
  if (t.id === 16) return sprinkler(g, t, dt, emit);
  if (t.id >= 15) specialTurn(g, t, dt, emit);
  if (t.id === 2) dodge(g, t, dt);
  if (t.id === 5 && (t.mine -= dt) <= 0) {
    lob(g, t, emit);
    t.mine = 2.85;
  }
  if (!t.locked) {
    if (t.id === 5)
      move(g, t, Math.cos(phase * 0.97), Math.sin(phase * 1.68), dt);
    if (
      t.id === 3 ||
      t.id === 4 ||
      t.id === 11 ||
      (t.id >= 15 && t.id !== 17) ||
      (t.id === 10 && distance(p, t) <= 260)
    ) {
      const angle = Math.atan2(p.y - t.y, p.x - t.x),
        side = Math.sin(phase) > 0 ? 1 : -1;
      move(g, t, -side * Math.sin(angle), side * Math.cos(angle), dt);
    }
    const lead =
      t.id === 1 ? Math.min(0.86, distance(t, p) / types[1][3] + 0.2) : 0;
    const target = {
      x: clamp(p.x + p.vx * lead, 21, g.width - 21),
      y: clamp(p.y + p.vy * lead, 21, g.height - 21),
    };
    const charge =
      t.id === 6 ? 0.72 : t.id === 9 ? 0.95 : t.id >= 10 ? 0.53 : 0.24;
    const bank =
      (t.id === 3 || t.id === 15) && t.cool <= charge
        ? bankAngle(g, t)
        : undefined;
    t.aim = bank ?? Math.atan2(target.y - t.y, target.x - t.x);
    if (
      t.cool <= charge &&
      (bank !== undefined || clearPath(t, target, g.walls, 5))
    ) {
      t.cool = charge;
      t.locked = true;
    }
  }
  if (t.locked && t.cool <= 0) shoot(g, t, emit);
}
