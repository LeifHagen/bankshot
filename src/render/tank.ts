import type { Arena, Tank } from "../simulation/model.js";
import type { State } from "./types.js";
import { types } from "../simulation/units.js";
import { geckoHidden } from "../simulation/enemies.js";
import { distance, clearPath } from "../simulation/geometry.js";
import { box, dot, ring, label, star, ink, white } from "./primitives.js";
export function wreck(c: CanvasRenderingContext2D, t: Tank, boss: boolean) {
  const paint = t.slot === 1 ? white : types[t.id][1];
  c.save();
  c.translate(t.x, t.y);
  c.rotate(t.angle);
  if (boss) c.scale(1.3, 1.3);
  const soot = c.createRadialGradient(0, 0, 4, 0, 0, 24);
  soot.addColorStop(0, "#261822b8");
  soot.addColorStop(1, "#30152400");
  dot(c, 0, 0, 24, soot);
  c.globalAlpha = 0.84;
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * 2, side * 10);
    c.rotate(side * 0.19);
    box(c, -12, -3, 22, 6, 2, "#2d2228");
    for (let x = -10; x < 9; x += 5) box(c, x, -2, 3, 3, 1, "#765444");
    c.restore();
  }
  box(c, -11, -8, 22, 16, 3, "#392732");
  box(c, -10, -8, 20, 13, 2, "#936043");
  box(c, -10, -8, 15, 3, 1, paint);
  dot(c, -2, 0, 6, "#37232a");
  dot(c, -2, 0, 3, "#1d1923");
  c.rotate(t.aim - t.angle + 0.7);
  box(c, 9, -2, 10, 5, 1, "#302633");
  dot(c, 9, 1, 6, "#392634");
  dot(c, 9, -1, 4.5, paint);
  dot(c, 9, -1, 4.5, "#371c29aa");
  box(c, -17, 4, 4, 3, 1, "#583423");
  box(c, -13, -12, 3, 3, 1, "#2e2329");
  c.restore();
}
export function tank(
  c: CanvasRenderingContext2D,
  t: Tank & { treadOffset?: number },
  g: Pick<Arena, "boss" | "players" | "walls" | "width" | "height">,
  state: State,
) {
  if ((state === "playing" || state === "paused") && geckoHidden(g, t)) return;
  const color = t.flash > 0 ? white : t.slot === 1 ? "#fafff7" : types[t.id][1];
  c.save();
  c.translate(t.x, t.y);
  if (
    t.id === 14 &&
    state === "playing" &&
    !t.locked &&
    t.recoil === 0 &&
    !g.players.some((p) => p.alive && distance(t, p) <= 150)
  )
    c.globalAlpha = 0.2;
  if ((t.id === 8 || t.attack === "ram") && t.locked) {
    c.save();
    c.rotate(t.aim);
    box(c, 0, -17, t === g.boss ? 530 : 450, 34, 4, "#ff342d60");
    c.restore();
  }
  if (t.id === 21 && t.locked) {
    for (const offset of t.lanes ?? []) {
      c.save();
      const a = t.aim + offset;
      c.rotate(a);
      const strike = t.attack === "strike";
      let length = 0,
        limit = Math.hypot(g.width, g.height);
      while (limit - length > 1) {
        const mid = (length + limit) / 2,
          point = { x: t.x + mid * Math.cos(a), y: t.y + mid * Math.sin(a) };
        if (
          point.x > 0 &&
          point.x < g.width &&
          point.y > 0 &&
          point.y < g.height &&
          clearPath(t, point, g.walls, 5)
        )
          length = mid;
        else limit = mid;
      }
      if (length <= 34) {
        c.restore();
        continue;
      }
      box(c, 34, -7, length - 34, 14, 6, strike ? "#ff375444" : "#ff9b2e33");
      c.setLineDash(strike ? [16, 5] : [7, 9]);
      c.beginPath();
      c.moveTo(34, 0);
      c.lineTo(length, 0);
      c.strokeStyle = strike ? "#ffeddb" : "#ffbf51";
      c.lineWidth = strike ? 3 : 2;
      c.stroke();
      c.restore();
    }
  }
  if (t.id === 14 && t.locked && !t.burst) {
    c.save();
    c.rotate(t.aim);
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 600, -0.42, 0.42);
    c.fillStyle = "#ffbf482c";
    c.fill();
    c.restore();
  }
  if ((t.id === 6 || t.id === 12) && t.locked) {
    c.save();
    c.rotate(t.aim);
    box(c, 0, -1, 1700, 2, 0, "#ff428abe");
    c.restore();
  }
  if (t === g.boss) {
    c.scale(1.32, 1.32);
    ring(c, 0, -5, 33, t.hp <= t.maxHp / 2 ? "#ff463b" : "#ffda62", 3);
  }
  c.save();
  c.translate(5, 5);
  c.rotate(t.angle);
  box(c, -24, -22, 50, 46, 10, "#35233d45");
  c.restore();
  c.save();
  c.rotate(t.angle);
  const heroTank = state === "menu";
  for (const y of [-21, 10]) {
    box(c, -23, y, 46, 13, 5, "#392723");
    box(c, -23, y - 2, 46, 11, 4, "#54382c");
    if (heroTank) {
      c.save();
      c.beginPath();
      c.roundRect(-22, y - 1, 44, 9, 3);
      c.clip();
    }
    for (
      let i = -20 - (t.treadOffset ?? 0);
      i <= (heroTank ? 23 : 19);
      i += 6
    ) {
      box(c, i, y, 4, 7, 1, "#93603f");
      box(c, i, y, 4, 1, 1, "#d69d69");
    }
    if (heroTank) c.restore();
  }
  if (heroTank) {
    box(c, -21, -20, 42, 36, 5, "#583222");
    box(c, -21, -21, 42, 35, 5, "#ab6537");
    box(c, -19, 11, 38, 2, 1, "#e9ac6e");
  }
  c.restore();
  for (const z of [3, 9]) {
    c.save();
    c.translate(0, -z);
    c.rotate(t.angle);
    box(c, -20, -16, 40, 32, 6, color);
    if (z === 3) {
      box(c, -20, -16, 40, 32, 6, "#995932");
      box(c, -18, 11, 36, 2, 1, "#d7975f");
    } else {
      box(c, -20, -16, 40, 32, 6, "#f3be82");
      box(c, -19, -15, 38, 29, 5, color);
      box(c, -17, -15, 34, 2, 1, "#fff2ca96");
      box(c, -18, 10, 36, 5, 2, "#32084830");
      for (let i = -6; i <= 6; i += 4) box(c, -17, i, 6, 2, 1, ink);
      for (const y of [-12, 8]) box(c, 15, y, 5, 5, 2, "#fff5af");
    }
    c.restore();
  }
  c.translate(0, -12);
  c.save();
  c.rotate(t.aim);
  const end = (t.id === 6 ? 41 : 33) - t.recoil * 7;
  if (t.id === 16) {
    for (let n = 0; n < 4; n++) {
      box(c, 0, -5, end, 10, 3, ink);
      box(c, 0, -4, end - 4, 7, 2, "#69d6fd");
      if (t.locked) {
        box(c, end, -2, 98, 4, 2, "#7fefff9c");
        dot(c, end, 0, 5, white);
      }
      c.rotate(Math.PI / 2);
    }
  }
  if (t.id === 7 || (t.id === 9 && !t.locked) || t.charging || t.shield) {
    for (const [r, paint] of [
      [30, ink],
      [28, t.id === 7 ? "#ffcf55" : color],
    ] as const) {
      c.beginPath();
      c.arc(0, 0, r, -1.3, 1.3);
      c.strokeStyle = paint;
      c.lineWidth = 7;
      c.stroke();
    }
  } else {
    box(c, 0, -5, end, 13, 3, "#77472e");
    box(c, 0, -6, end, 10, 2, "#db995e");
    box(c, 0, -5, end, 3, 1, "#ffe2aa");
    box(c, end - 12, -6, 5, 11, 1, color);
    box(c, end - 6, -7, 8, 14, 2, ink);
    box(c, end - 5, -5, 6, 4, 1, "#8393a4");
  }
  if (t.locked) dot(c, end, 0, 4 + 3 * Math.sin(t.cool * 40), white);
  c.restore();
  dot(c, 0, 3, 15, "#25213680");
  dot(c, 0, 0, 15, "#874d2a");
  dot(c, 0, -2, 15, "#c98b54");
  dot(c, 0, -5, 15, "#ffdb9d");
  dot(c, 0, -5, 13.7, color);
  for (const y of [-13, -9, -3, 2]) {
    c.beginPath();
    c.moveTo(-10, y);
    c.bezierCurveTo(-3, y - 2, 3, y + 2, 10, y);
    c.strokeStyle = "#5a301f38";
    c.lineWidth = 1;
    c.stroke();
  }
  box(c, -6, -16, 10, 2, 1, "#fff5d982");
  if (t === g.boss) {
    ring(c, 0, -5, 14, "#ffda62", 2);
    label(c, "♛", 0, -5, 22, ink);
  } else if (t.id >= 8) {
    ring(c, 0, -5, 14, "#ffe591", 2);
    const badge: Record<number, string> = {
      8: "»",
      9: "◆",
      10: "◈",
      11: "✹",
      15: "➚",
      16: "✿",
      17: "✧",
      18: "▲",
      19: t.hp === 2 ? "Ⅱ" : "Ⅰ",
      20: "◎",
    };
    label(c, badge[t.id], 0, -5, 19, [10, 17, 19].includes(t.id) ? ink : white);
  } else if (!t.id) star(c, 0, -4, 10, t.slot === 1 ? ink : white);
  else if (t.id === 5) {
    dot(c, 0, -5, 9, ink);
    dot(c, 0, -5, 5, "#10243d");
  } else {
    c.save();
    c.translate(0, -5);
    c.rotate(t.aim);
    const count = t.id === 4 ? 3 : 1;
    for (let n = 0; n < count; n++)
      box(c, -5, (n - (count - 1) / 2) * 5 - 2, 11, 3.5, 1.5, ink);
    c.restore();
  }
  c.restore();
}
