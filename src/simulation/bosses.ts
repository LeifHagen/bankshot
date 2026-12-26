import type { Arena, Tank, Emit } from "./model.js";
import { distance, clearPath, clamp } from "./geometry.js";
import { markZone } from "./specials.js";
import { launchShell } from "./combat.js";
import { pursue, lob, ramContact, bankAngle } from "./enemies.js";
import { move } from "./arena.js";
import { types } from "./units.js";
export const bossHints = [
  "Watch the bank shots and mine targets. Mines deal 3 damage.",
  "Dodge the charge. Hit the open shield or mine its path.",
  "Follow the tracks. Strike when the seven-shot sweep starts.",
  "Dodge the fan, then reverse for the aimed shot. Hit the open shield or mine its path.",
];
function crucibleTurn(
  g: Arena,
  t: Tank,
  p: Tank,
  urgent: boolean,
  dt: number,
  emit: Emit,
) {
  const range = distance(t, p),
    angle = Math.atan2(p.y - t.y, p.x - t.x);
  // Keep pressure on cover and on the second gunner, even without a direct firing lane.
  if ((t.mine -= dt) <= 0) {
    const other = g.players.find((o) => o.alive && o !== p);
    markZone(g, t, emit, other ?? p);
    t.mine = urgent ? 1.85 : 2.65;
  }
  if (t.locked) {
    if (t.cool > 0) return;
    for (const offset of t.lanes ?? [])
      launchShell(
        g,
        t,
        t.aim + offset,
        t.attack === "fan" ? 355 : 505,
        0,
        emit,
      );
    t.locked = false;
    t.shield = false;
    if (t.attack === "fan") {
      t.attack = "track";
      t.cool = urgent ? 0.2 : 0.32;
    } else {
      t.attack = "recover";
      t.cool = urgent ? 0.55 : 0.85;
    }
    return;
  }
  if (t.attack === "recover") {
    if (t.cool > 0) return;
    t.attack = "hunt";
    t.cool = urgent ? 0.32 : 0.55;
  }
  if (t.attack === "track") {
    const lead = Math.min(0.65, range / (505 * g.enemySpeed) + 0.18);
    t.aim = Math.atan2(p.y + p.vy * lead - t.y, p.x + p.vx * lead - t.x);
    if (t.cool <= 0) {
      t.attack = "strike";
      t.locked = true;
      t.lanes = [0];
      t.cool = urgent ? 0.32 : 0.46;
    }
    return;
  }
  t.shield = true;
  const visible = clearPath(t, p, g.walls, 5);
  if (visible && range < 700 && t.cool <= 0) {
    const spread = clamp(Math.atan2(145, range), 0.2, 0.65);
    t.attack = "fan";
    t.aim = angle;
    t.locked = true;
    t.cool = urgent ? 0.46 : 0.62;
    t.lanes = urgent
      ? [-2 * spread, -spread, 0, spread, 2 * spread]
      : [-spread, 0, spread];
    return;
  }
  if (!visible || range > 280) pursue(g, t, dt);
  else {
    const side = Math.sin(g.time * 2) > 0 ? 1 : -1;
    move(g, t, -Math.sin(angle) * side, Math.cos(angle) * side, dt);
  }
  t.aim = angle;
}
export function bossTurn(g: Arena, t: Tank, dt: number, emit: Emit) {
  const p = t.focus ?? g.player,
    urgent = t.hp <= t.maxHp / 2;
  if (t.id === 21) return crucibleTurn(g, t, p, urgent, dt, emit);
  const angle = Math.atan2(p.y - t.y, p.x - t.x);
  const range = distance(t, p);
  if (t.id === 14 && !t.locked) {
    const delta = Math.atan2(Math.sin(angle - t.aim), Math.cos(angle - t.aim));
    t.aim += clamp(delta, -5 * dt, 5 * dt);
  }
  if (t.id === 12 && (t.mine -= dt) <= 0) {
    lob(g, t, emit);
    t.mine = urgent ? 2.7 : 3.8;
  }
  if (t.charging) {
    const before = { x: t.x, y: t.y };
    move(g, t, Math.cos(t.aim), Math.sin(t.aim), dt);
    ramContact(g, t, 53, emit);
    if (t.cool <= 0 || distance(before, t) < 0.6) {
      t.charging = false;
      t.recovering = true;
      t.cool = urgent ? 0.78 : 1.15;
      emit("ping", t.x, t.y, types[t.id][1]);
    }
    return;
  }
  if (t.recovering) {
    if (t.cool > 0) return;
    t.recovering = false;
    t.cool = 0.45;
  }
  if (t.locked) {
    if (t.cool > 0) return;
    if (t.attack === "ram") {
      t.charging = true;
      t.locked = false;
      t.cool = 1;
      t.shield = false;
      t.nextShot = true;
      return;
    }
    const sweep = t.id === 14;
    const offset = sweep ? (t.burst - 3) * 0.14 : 0;
    launchShell(g, t, t.aim + offset, types[t.id][3], types[t.id][5], emit);
    if (sweep && ++t.burst < 7) {
      t.cool = 0.12;
      return;
    }
    t.burst = 0;
    t.locked = false;
    t.nextShot = false;
    t.cool = urgent ? 0.87 : 1.32;
    return;
  }
  const visible = clearPath(t, p, g.walls, 5);
  const lane =
    t.id === 13 && clearPath(t, p, [...g.walls, ...g.pits], t.radius - 0.01);
  t.shield = t.id === 13;
  if (t.cool <= 0) {
    const bank = t.id === 12 ? bankAngle(g, t) : undefined;
    const aligned = t.id !== 14 || Math.cos(angle - t.aim) > 0.99999;
    if (aligned && (visible || bank !== undefined)) {
      t.attack = lane && !t.nextShot && range < 650 ? "ram" : "shot";
      if (t.id !== 14) t.aim = bank ?? angle;
      t.locked = true;
      t.shield = false;
      t.cool = t.attack === "ram" ? 0.7 : t.id === 13 ? 0.95 : 0.62;
      return;
    }
  }
  if (!visible || range > (t.id === 13 ? 190 : 350)) pursue(g, t, dt);
  else {
    const side = Math.sin(g.time * 2) > 0 ? 1 : -1;
    move(g, t, -Math.sin(angle) * side, Math.cos(angle) * side, dt);
    if (t.id !== 14) t.aim = angle;
  }
}
