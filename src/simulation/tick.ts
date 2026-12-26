import type { Arena, Input, Emit } from "./model.js";
import { magazineSize, move } from "./arena.js";
import { shoot, mine, advance, damage } from "./combat.js";
import { chooseTarget, enemyTurn } from "./enemies.js";
import { bossTurn } from "./bosses.js";
import { updateZones } from "./specials.js";
import { types } from "./units.js";
import { distance, touches } from "./geometry.js";
export function tick(
  g: Arena,
  firstInput: Input | null,
  dt: number,
  emit: Emit,
  secondInput: Input | null = null,
) {
  g.time += dt;
  while (g.tracks.length && g.time - g.tracks[0].time > 12) g.tracks.shift();
  for (const t of g.tanks) {
    if (!t.alive) continue;
    t.cool -= dt;
    t.flash = Math.max(0, t.flash - dt);
    t.recoil = Math.max(0, t.recoil - dt * 7);
    if (!t.id) {
      if (t.reload > 0 && (t.reload -= dt) <= 0) t.ammo = magazineSize;
      const input = t.slot === 0 ? firstInput : secondInput;
      if (!input) {
        t.vx = 0;
        t.vy = 0;
        continue;
      }
      const { x, y } = t;
      move(g, t, input.dx, input.dy, dt);
      t.vx = (t.x - x) / dt;
      t.vy = (t.y - y) / dt;
      t.aim = Math.atan2(input.y - t.y, input.x - t.x);
      if (input.fire) shoot(g, t, emit);
      if (input.mine) mine(g, t);
      continue;
    }
    if (g.mission) chooseTarget(g, t);
    if (t === g.boss) bossTurn(g, t, dt, emit);
    else enemyTurn(g, t, dt, emit);
  }
  for (const s of g.shots) if (!s.dead) advance(g, s, dt, emit);
  g.shots = g.shots.filter((s) => !s.dead);
  updateZones(g, dt, emit);
  for (const m of g.mines) {
    if (m.flight !== undefined && m.flight > 0) {
      m.flight -= dt;
      if (m.flight <= 0) emit("ping", m.x, m.y, types[5][1]);
      continue;
    }
    m.life -= dt;
    m.arm -= dt;
    if (
      m.arm <= 0 &&
      m.life > 0.16 &&
      g.tanks.some(
        (t) =>
          t.alive && (t.id === 0) !== (m.owner.id === 0) && distance(t, m) < 65,
      )
    )
      m.life = 0.16;
    if (m.life <= 0) {
      emit("boom", m.x, m.y, "#ffb838");
      g.walls = g.walls.filter((w) => !w.crate || !touches(m.x, m.y, 92, w));
      for (const t of g.tanks)
        if (
          t.alive &&
          (m.owner.id || t.id || m.owner === t) &&
          distance(t, m) < 110
        ) {
          damage(t, 3, emit);
        }
      for (const o of g.mines)
        if (
          !(o.flight !== undefined && o.flight > 0) &&
          o.life > 0 &&
          distance(m, o) < 100
        )
          o.life = Math.min(o.life, 0.08);
    }
  }
  g.mines = g.mines.filter((m) => m.life > 0);
  return !g.players.some((t) => t.alive)
    ? "lost"
    : g.tanks.some((t) => t.id && t.alive)
      ? "playing"
      : "won";
}
