import type { Arena, Point, Tank, Input } from "./model.js";
import { distance, clearPath } from "./geometry.js";
import { canOccupy } from "./arena.js";
import { geckoHidden } from "./enemies.js";
// Only the local preview generates P2 input. The simulation accepts two independent frames.
export function previewInputs(
  g: Arena,
  input: Input,
): [Input | null, Input | null] {
  const [blue, partner] = g.players;
  if (!partner?.alive) return [input, null];
  if (!blue.alive) return [null, input];
  return [input, wingman(g, partner)];
}
function wingmanPathClear(g: Arena, t: Tank, a: Point, b: Point) {
  const steps = Math.ceil(distance(a, b) / 5);
  for (let i = 1; i <= steps; i++)
    if (
      !canOccupy(
        g,
        t,
        a.x + ((b.x - a.x) * i) / steps,
        a.y + ((b.y - a.y) * i) / steps,
      )
    )
      return false;
  return true;
}
// Search from the tank to a firing position, not through the target or across a pit.
function firingRoute(g: Arena, t: Tank, mark: Tank) {
  const start = {
    x: Math.floor(t.x / 50) * 50 + 25,
    y: Math.floor(t.y / 50) * 50 + 25,
  };
  const queue = [start],
    parent = new Map<number, Point | null>([
      [start.x + start.y * g.width, null],
    ]);
  for (const point of queue) {
    if (distance(point, mark) < 390 && clearPath(point, mark, g.walls, 6)) {
      let next: Point | null | undefined = point;
      while (next && !wingmanPathClear(g, t, t, next))
        next = parent.get(next.x + next.y * g.width);
      if (next && distance(t, next) > 3) return next;
    }
    for (const [dx, dy] of [
      [50, 0],
      [-50, 0],
      [0, 50],
      [0, -50],
    ]) {
      const x = point.x + dx,
        y = point.y + dy,
        key = x + y * g.width;
      if (parent.has(key) || !canOccupy(g, t, x, y)) continue;
      if (
        point === start &&
        !wingmanPathClear(g, t, t, start) &&
        !wingmanPathClear(g, t, t, { x, y })
      )
        continue;
      parent.set(key, point);
      queue.push({ x, y });
    }
  }
  return start;
}
function wingman(g: Arena, t: Tank): Input | null {
  if (
    t.plan &&
    (t.planUntil ?? 0) > g.time &&
    t.mark?.alive &&
    (!t.waypoint || distance(t, t.waypoint) > 4)
  )
    return { ...t.plan, mine: false, fire: false };
  let mark,
    open = false,
    best = Infinity;
  for (const enemy of g.tanks) {
    if (!enemy.id || !enemy.alive || geckoHidden(g, enemy)) continue;
    const visible = clearPath(t, enemy, g.walls, 6);
    const score =
      distance(t, enemy) + (visible ? 0 : 350) - (t.mark === enemy ? 70 : 0);
    if (score < best) {
      best = score;
      mark = enemy;
      open = visible;
    }
  }
  if (!mark) return null;
  const prior = t.mark === mark ? t.waypoint : null;
  t.mark = mark;
  const range = distance(t, mark),
    angle = Math.atan2(mark.y - t.y, mark.x - t.x);
  const side = Math.sin(g.time * 1.7) > 0 ? 1 : -1;
  let dx = -side * Math.sin(angle),
    dy = side * Math.cos(angle);
  t.waypoint = null;
  if (!open || range > 425) {
    const point =
        prior && distance(t, prior) > 4 && wingmanPathClear(g, t, t, prior)
          ? prior
          : firingRoute(g, t, mark),
      heading = Math.atan2(point.y - t.y, point.x - t.x);
    t.waypoint = point;
    dx = Math.cos(heading);
    dy = Math.sin(heading);
  } else if (range < 155) {
    dx = -Math.cos(angle);
    dy = -Math.sin(angle);
  }
  let mine = false;
  if (
    range < 165 &&
    [7, 8, 13].includes(mark.id) &&
    !((t.nextMine ?? 0) > g.time)
  ) {
    mine = true;
    t.nextMine = g.time + 4;
  }
  for (const s of g.shots) {
    if (!s.owner.id) continue;
    const speed = Math.hypot(s.dx, s.dy),
      x = t.x - s.x,
      y = t.y - s.y;
    const along = (x * s.dx + y * s.dy) / speed,
      across = (y * s.dx - x * s.dy) / speed;
    if (along > 0 && along < 130 && Math.abs(across) < 31) {
      const sign = across < 0 ? -1 : 1;
      t.waypoint = null;
      dx = (-sign * s.dy) / speed;
      dy = (sign * s.dx) / speed;
      break;
    }
  }
  const hazard =
    g.mines.find((m) => distance(t, m) < 118) ??
    g.zones.find((z) => distance(t, z) < z.radius + 40);
  if (hazard) {
    t.waypoint = null;
    const escape = Math.atan2(t.y - hazard.y, t.x - hazard.x);
    dx = Math.cos(escape);
    dy = Math.sin(escape);
  }
  if (!t.waypoint) {
    const heading = Math.atan2(dy, dx);
    for (const turn of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = heading + (turn * Math.PI) / 4;
      const x = Math.cos(a),
        y = Math.sin(a);
      if (wingmanPathClear(g, t, t, { x: t.x + 32 * x, y: t.y + 32 * y })) {
        dx = x;
        dy = y;
        break;
      }
    }
  }
  const fire = open && !((t.fireAt ?? 0) > g.time) && t.ammo > 0 && t.cool <= 0;
  if (fire) t.fireAt = g.time + 0.64;
  t.planUntil = g.time + 0.11;
  t.plan = { dx, dy, x: mark.x, y: mark.y, fire, mine };
  return t.plan;
}
