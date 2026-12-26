import type { Arena, Tank, Shell, Emit } from "./model.js";
import { types } from "./units.js";
import { reloadTime } from "./arena.js";
import { touches, distance } from "./geometry.js";
export function shoot(g: Arena, t: Tank, emit: Emit) {
  const [, , , speed, delay, banks] = types[t.id];
  if (
    t.cool > 0 ||
    !t.ammo ||
    (t.id &&
      g.shots.filter((s) => s.owner === t).length >= (t.id === 11 ? 7 : 3))
  )
    return;
  const a =
    t.aim +
    (t.id === 4
      ? (t.burst - 1) * 0.19
      : t.id === 11
        ? (t.burst - 3) * 0.145
        : 0);
  launchShell(g, t, a, speed, banks, emit);
  if (!t.id) {
    t.ammo--;
    t.reload = reloadTime;
  }
  if (t.id === 4) t.burst = (t.burst + 1) % 3;
  if (t.id === 11) t.burst = (t.burst + 1) % 7;
  t.cool = t.burst ? (t.id === 11 ? 0.105 : 0.16) : delay;
  t.locked = !!t.burst;
}
export function launchShell(
  g: Arena,
  t: Tank,
  a: number,
  speed: number,
  banks: number,
  emit: Emit,
) {
  if (t.id) speed *= g.enemySpeed;
  g.shots.push({
    serial: ++g.shotSerial,
    x: t.x,
    y: t.y,
    dx: speed * Math.cos(a),
    dy: speed * Math.sin(a),
    owner: t,
    banks,
    armed: false,
    travel: 0,
    nextEmber: 40,
  });
  t.recoil = 1;
  emit("fire", t.x + 30 * Math.cos(a), t.y + 30 * Math.sin(a), types[t.id][1]);
}
export function mine(g: Arena, t: Tank) {
  if (g.mines.filter((m) => m.owner === t).length < 2)
    g.mines.push({ x: t.x, y: t.y, owner: t, life: 7, arm: 0.45 });
}
export function damage(t: Tank, amount: number, emit: Emit) {
  t.hp = Math.max(0, t.hp - amount);
  t.alive = t.hp > 0;
  t.flash = 0.15;
  emit(t.alive ? "hit" : "boom", t.x, t.y, types[t.id][1]);
}
export function advance(g: Arena, s: Shell, dt: number, emit: Emit) {
  let hit = false;
  s.travel += Math.hypot(s.dx, s.dy) * dt;
  for (const axis of ["x", "y"] as const) {
    const key = axis === "x" ? "dx" : "dy";
    const old = s[axis];
    s[axis] += s[key] * dt;
    if (
      s[axis] < 5 ||
      s[axis] > (axis === "x" ? g.width - 5 : g.height - 5) ||
      g.walls.some((w) => touches(s.x, s.y, 5, w))
    ) {
      s[axis] = old;
      s[key] *= -1;
      hit = true;
    }
  }
  if (hit) {
    emit("ping", s.x, s.y, "#ffdb83");
    if (s.banks-- <= 0) {
      s.dead = true;
      return;
    }
    if (s.owner.id === 15 && !s.armed) {
      s.dx *= 2.45;
      s.dy *= 2.45;
    }
    s.armed = true;
  }
  if ((s.owner.id === 18 || s.owner.id === 21) && s.travel >= s.nextEmber) {
    s.nextEmber += 15;
    if (!g.pits.some((w) => touches(s.x, s.y, 1, w)))
      g.zones.push({
        x: s.x,
        y: s.y,
        kind: "ember",
        radius: 11,
        delay: 0.12,
        life: 1.45,
      });
  }
  for (const o of g.shots)
    if (
      s !== o &&
      !o.dead &&
      !(s.owner === o.owner && (s.owner.id === 16 || s.owner.id === 21)) &&
      distance(s, o) < 11
    ) {
      o.dead = s.dead = true;
      emit("ping", s.x, s.y, "white");
      return;
    }
  for (const m of g.mines)
    if (
      !(m.flight !== undefined && m.flight > 0) &&
      distance(s, m) < 16 &&
      (m.owner !== s.owner || s.armed || s.travel > 24)
    ) {
      m.life = 0;
      s.dead = true;
      return;
    }
  for (const t of g.tanks)
    if (
      t.alive &&
      (t.id || s.owner.id || t === s.owner) &&
      (t !== s.owner ||
        (s.armed && t.id !== 3 && t.id !== 15 && t !== g.boss)) &&
      distance(t, s) < t.radius + 3
    ) {
      if (
        (t.id === 7 || (t.id === 9 && !t.locked) || t.shield || t.charging) &&
        (s.x - t.x) * Math.cos(t.aim) + (s.y - t.y) * Math.sin(t.aim) > 6
      ) {
        s.dead = true;
        emit("ping", s.x, s.y, types[t.id][1]);
        return;
      }
      damage(t, 1, emit);
      s.dead = true;
      return;
    }
}
