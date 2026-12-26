import type { Arena, Rect } from "../simulation/model.js";
import { box, dot, ring, label, white } from "./primitives.js";
import { touches } from "../simulation/geometry.js";
import { ventPhase, blastLife } from "../simulation/specials.js";
import { types } from "../simulation/units.js";
export function basalt(c: CanvasRenderingContext2D, g: Arena) {
  const { width: w, height: h } = g;
  box(c, -15, -10, w + 30, h + 32, 17, "#422337");
  box(c, -15, -15, w + 30, h + 30, 17, "#d34b27");
  box(c, -10, -10, w + 20, h + 20, 12, "#ffb544");
  const light = c.createRadialGradient(w / 2, h / 2, 30, w / 2, h / 2, w * 0.6);
  light.addColorStop(0, "#806575");
  light.addColorStop(0.72, "#58465c");
  light.addColorStop(1, "#35253c");
  box(c, 0, 0, w, h, 8, light);
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  let seed = 31 + g.index;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < h + 80; y += 64)
    for (let x = 0; x < w + 84; x += 74) {
      const cx = x + ((y / 64) % 2) * 37;
      c.beginPath();
      for (let i = 0; i < 6; i++)
        c.lineTo(
          cx + 41 * Math.sin((i * Math.PI) / 3),
          y + 41 * Math.cos((i * Math.PI) / 3),
        );
      c.closePath();
      c.fillStyle = rand() > 0.5 ? "#ffdbc30d" : "#231b2e14";
      c.fill();
      if (rand() < 0.13) {
        c.strokeStyle = "#ff935039";
        c.lineWidth = 1.6;
        c.stroke();
      }
    }
  for (let n = 0; n < 640; n++)
    dot(
      c,
      rand() * w,
      rand() * h,
      rand() * 2,
      n % 6 ? "#281a3330" : "#ffd287ac",
    );
  for (const { x, y, width, height } of g.pits) {
    box(c, x, y, width, height, 9, "#352231");
    box(c, x + 3, y + 3, width - 6, height - 6, 7, "#ffce45");
    box(c, x + 6, y + 6, width - 12, height - 12, 6, "#ff621d");
    for (let k = 0; k < (width * height) / 200; k++) {
      const a = x + 12 + rand() * (width - 24),
        b = y + 12 + rand() * (height - 24);
      dot(c, a, b, 3 + rand() * 6, k % 4 ? "#e73416a6" : "#ffb622");
      if (k % 4 === 0) dot(c, a - 1, b - 2, 2, "#fff487");
    }
  }
  c.restore();
}
export function basaltWall(
  c: CanvasRenderingContext2D,
  w: Rect & { crate?: boolean },
) {
  box(c, w.x + 7, w.y + 6, w.width, w.height, 6, "#160f28aa");
  for (let x = w.x; x < w.x + w.width; x += 50)
    for (let y = w.y; y < w.y + w.height; y += 50) {
      box(c, x, y - 13, 50, 63, 7, "#21172c");
      box(c, x + 2, y - 13, 46, 55, 6, "#43314c");
      box(c, x + 1, y - 19, 48, 50, 6, "#b5989c");
      box(c, x + 3, y - 15, 44, 44, 5, "#65546d");
      box(c, x + 5, y - 12, 40, 36, 4, "#392f4e");
      c.beginPath();
      c.moveTo(x + 6, y + 11);
      c.lineTo(x + 21, y + 4);
      c.lineTo(x + 27, y + 10);
      c.lineTo(x + 44, y - 5);
      c.strokeStyle = "#ff6f32";
      c.lineWidth = 2;
      c.stroke();
    }
}
export function eruptionArc(
  c: CanvasRenderingContext2D,
  z: Extract<Arena["zones"][number], { kind: "blast" }>,
) {
  const progress = 1 - z.delay / 1.2;
  const arc = Math.min(120, Math.max(24, Math.min(z.fromY, z.y) - 16));
  const point = (u: number) => [
    z.fromX + (z.x - z.fromX) * u,
    z.fromY + (z.y - z.fromY) * u - 4 * arc * u * (1 - u),
  ];
  ring(c, z.fromX, z.fromY, 25 + progress * 14, z.color, 4);
  for (let i = 0; i <= 40; i++) {
    const [x, y] = point(i / 40);
    dot(c, x, y, 2.3, i / 40 < progress ? z.color : "#ffefa59c");
  }
  for (let i = 7; i >= 0; i--) {
    const [x, y] = point(Math.max(0, progress - i * 0.012));
    dot(c, x, y, 10 - i, i ? z.color : "#ff6b20");
    if (!i) dot(c, x, y, 6, "#fff7a0");
  }
}
function eruptionGround(
  c: CanvasRenderingContext2D,
  g: Arena,
  z: Extract<Arena["zones"][number], { kind: "blast" }>,
) {
  const { x, y, radius: r } = z;
  c.save();
  c.beginPath();
  c.rect(0, 0, g.width, g.height);
  c.clip();
  for (const w of [...g.pits, ...g.walls]) {
    if (!touches(x, y, r + 6, w)) continue;
    c.beginPath();
    c.rect(0, 0, g.width, g.height);
    c.rect(w.x, w.y, w.width, w.height);
    c.clip("evenodd");
  }
  if (z.delay > 0) {
    ring(c, x, y, r, z.color, 4);
    ring(c, x, y, (r * z.delay) / 1.2, "#ffb635");
    label(c, "!", x, y, 25, white);
  } else {
    // Vents are walkable. Keep the danger outline but let the glow show through the slots.
    ring(c, x, y, r - 2, "#ffba39", 4);
    for (const w of g.terrain) {
      if (!touches(x, y, r, w)) continue;
      c.beginPath();
      c.rect(0, 0, g.width, g.height);
      if (ventPhase(g, w) >= 2.7) c.roundRect(w.x, w.y, w.width, w.height, 8);
      else
        for (let bar = w.x + 6; bar < w.x + w.width; bar += 12)
          c.roundRect(bar, w.y + 6, 6, w.height - 12, 3);
      c.clip("evenodd");
    }
    c.translate(x, y);
    const age = blastLife - z.life,
      shock = Math.min(1, age / 0.26),
      heat = z.life / blastLife;
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, r);
    glow.addColorStop(0, `rgb(255 ${150 + 95 * heat} ${40 + 128 * heat})`);
    glow.addColorStop(0.36, "#ff6317");
    glow.addColorStop(0.78, "#a3261a");
    glow.addColorStop(1, "#401a30");
    dot(c, 0, 0, r - 4, glow);
    for (let i = 0; i < 13; i++) {
      c.rotate((Math.PI * 2) / 13);
      const reach = r * (0.64 + 0.23 * Math.sin(i * 7));
      c.beginPath();
      c.moveTo(8, 0);
      c.lineTo(23, 4);
      c.lineTo(reach * 0.75, -3);
      c.lineTo(reach, 1);
      c.lineWidth = 1 + heat * 3;
      c.strokeStyle = "#ffce4b";
      c.stroke();
    }
    if (shock < 1) {
      c.globalAlpha = 1 - shock;
      dot(c, 0, 0, r * 0.78 * (1 - shock), "#fffde0");
      ring(c, 0, 0, (r - 8) * (1 - (1 - shock) ** 3), "#fffacd", 10);
    }
    const flight = Math.min(1, age / 0.52);
    if (flight < 1) {
      c.globalAlpha = Math.min(1, flight * 12) * (1 - flight * flight);
      for (let i = 0; i < 22; i++) {
        const a = i * 2.4,
          d =
            (r - 6) * (1 - (1 - flight) ** 2) * (0.76 + 0.22 * Math.cos(i * 4));
        const px = Math.cos(a) * d,
          py = Math.sin(a) * d * 0.75 - 16 * Math.sin(Math.PI * flight);
        const size = 2 + (i % 4);
        dot(c, px, py, size, "#532037");
        dot(c, px, py - 1, size * 0.72, i % 2 ? "#fff9bc" : "#ff9621");
      }
    }
  }
  c.restore();
}
export function hazards(c: CanvasRenderingContext2D, g: Arena) {
  if (g.chapter === 3)
    for (const w of g.terrain) {
      const phase = ventPhase(g, w),
        hot = phase >= 3.8,
        warn = phase >= 2.7;
      box(
        c,
        w.x,
        w.y,
        w.width,
        w.height,
        8,
        hot ? "#ff3611" : warn ? "#ffb933" : "#31263c",
      );
      for (let x = w.x + 6; x < w.x + w.width; x += 12)
        box(
          c,
          x,
          w.y + 6,
          6,
          w.height - 12,
          3,
          hot ? "#ffbd32" : warn ? "#914226" : "#73556a",
        );
      if (warn)
        label(
          c,
          hot ? "▲" : "!",
          w.x + w.width / 2,
          w.y + w.height / 2,
          30,
          white,
        );
    }
  for (const z of g.zones) {
    const { x, y, radius: r } = z;
    if (z.kind === "ember") {
      if (z.delay > 0) continue;
      const size = Math.min(1, z.life * 2);
      dot(c, x, y, r * size, "#ff421a");
      dot(c, x, y - 2, 7 * size, "#ffab21");
      dot(c, x, y - 4 + Math.sin(g.time * 17 + x) * 3, 4 * size, "#fff8ac");
    } else eruptionGround(c, g, z);
  }
  for (const t of g.tanks)
    if (t.alive && t.destination) {
      const { x, y } = t.destination;
      ring(c, x, y, 30, types[t.id][1], 4);
      ring(c, x, y, t.mine * 30, white);
      label(c, "✧", x, y, 24, white);
    }
}
