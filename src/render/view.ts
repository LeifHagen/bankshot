import type { Arena, Rect, Tank } from "../simulation/model.js";
import type { State, Particle } from "./types.js";
import { basalt, basaltWall, hazards, eruptionArc } from "./volcano.js";
import { landscape, outdoorWall } from "./outdoors.js";
import { types } from "../simulation/units.js";
import { flightTime } from "../simulation/enemies.js";
import { touches } from "../simulation/geometry.js";
import { magazineSize, reloadTime } from "../simulation/arena.js";
import { chapterLength, chapters } from "../campaign/index.js";
import { canvas, context, screen, scenery, projection } from "./surface.js";
import { tank, wreck } from "./tank.js";
import { box, dot, ring, label, ink, white } from "./primitives.js";
function stud(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient,
) {
  dot(c, x, y + 3, r, "#42233440");
  dot(c, x, y, r, color);
  box(c, x - r * 0.55, y - r * 0.65, r, 2, 1, "#ffffff85");
}
let backdrop: Arena | null = null;
function ensureScenery(g: Arena) {
  if (backdrop !== g) {
    tabletop(g);
    backdrop = g;
  }
}
function maple(c: CanvasRenderingContext2D) {
  const shades = ["#efd2ab", "#f3d8b4", "#f0cfaa", "#f6dcb9", "#f2d3ac"];
  let seed = 173;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let row = 0; row < 7; row++) {
    const y = (row * 550) / 7,
      h = 550 / 7;
    c.save();
    c.beginPath();
    c.rect(0, y, 1000, h);
    c.clip();
    box(c, 0, y, 1000, h + 1, 0, shades[row % shades.length]);
    const knot = 80 + random() * 840,
      center = y + 22 + random() * 32;
    for (let line = 0; line < 66; line++) {
      const base = y + random() * h,
        start = random() * 1250 - 300,
        length = 70 + random() * 510;
      const phase = random() * 6,
        offset = base - center;
      c.beginPath();
      for (let x = start; x < start + length; x += 5) {
        const bend =
          Math.sign(offset) *
          9 *
          Math.exp(-(((x - knot) / 76) ** 2) - Math.abs(offset) / 16);
        c.lineTo(
          x,
          base +
            bend +
            1.7 * Math.sin(x / 75 + row) +
            0.8 * Math.sin(x / 33 + phase),
        );
      }
      c.lineWidth = 0.4 + random() * 1.35;
      c.strokeStyle = line % 3 ? "#a0623020" : "#fff6d944";
      c.stroke();
    }
    for (let r = 1; r <= 3; r++) {
      c.beginPath();
      c.ellipse(knot, center, 10 * r, 2.5 * r, 0, 0, Math.PI * 2);
      c.strokeStyle = "#a464342c";
      c.lineWidth = 1;
      c.stroke();
    }
    box(c, 0, y, 1000, 1.4, 0, "#92542a49");
    box(c, 0, y + 1.4, 1000, 1, 0, "#fff7d980");
    c.restore();
  }
  const light = c.createRadialGradient(430, 185, 35, 500, 265, 578);
  light.addColorStop(0, "#fff8db29");
  light.addColorStop(1, "#9448161c");
  box(c, 0, 0, 1000, 550, 5, light);
}
function tabletop(g: Arena) {
  const c = context(scenery);
  c.resetTransform();
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.setTransform(projection);
  if (g.chapter) {
    if (g.chapter === 3) basalt(c, g);
    else landscape(c, g);

    return;
  }
  box(c, -15, -8, 1030, 578, 19, "#ad8067");
  box(c, -15, -13, 1030, 577, 19, "#d6a082");
  box(c, -15, -16, 1030, 577, 19, "#fff1d9");
  box(c, -13, -13, 1026, 573, 17, "#f4d5ae");
  box(c, -4, -6, 1008, 560, 10, "#b48d78");
  maple(c);
  for (const x of [12, 988])
    for (const y of [12, 538]) stud(c, x, y, 6, "#fff1b7");
  for (const { x, y, width: w, height: h } of g.pits) {
    box(c, x, y, w, h + 2, 9, "#fff9da99");
    box(c, x, y, w, h, 8, "#7e899e");
    box(c, x + 3, y + 3, w - 6, h - 9, 6, "#55627b");
    box(c, x + 5, y + 4, w - 10, h - 20, 5, "#414d66");
    for (let i = 8; i < w - 6; i += 13)
      box(c, x + i, y + h - 6, 7, 3, 1, "#ffc564");
  }
}
export function wall(
  c: CanvasRenderingContext2D,
  w: Rect & { crate?: boolean },
) {
  const { x, y, width, height, crate } = w;
  box(c, x + 7, y + 6, width + 4, height, 8, "#46344c32");
  box(c, x + 2, y + 2, width + 1, height, 7, "#46344c38");
  for (let i = x; i < x + width; i += 50)
    for (let j = y; j < y + height; j += 50) {
      const top = crate ? "#ffb597" : "#ffe4bd";
      box(c, i, j - 15, 50, 65, 6, crate ? "#ba6f5c" : "#bc8769");
      box(c, i + 1, j - 15, 48, 62, 5, crate ? "#df8876" : "#e3b08a");
      box(c, i + 2, j - 14, 4, 59, 2, "#fff5c539");
      box(c, i, j - 18, 50, 51, 6, crate ? "#e79177" : "#efbf96");
      box(c, i + 1, j - 19, 48, 49, 6, crate ? "#ffcb77" : "#fff2c4");
      box(c, i + 2, j - 16, 46, 45, 5, top);
      if (crate) {
        c.save();
        c.translate(i + 25, j + 6);
        c.rotate(Math.PI / 4);
        for (let k = 0; k < 2; k++) {
          box(c, -23, -3, 46, 7, 2, "#ab4228");
          box(c, -23, -4, 46, 4, 2, "#ffcf78");
          c.rotate(Math.PI / 2);
        }
        c.restore();
      } else {
        for (let n = 0; n < 3; n++)
          box(
            c,
            i + 6 + n * 4,
            j - 8 + n * 12,
            20 + n * 3,
            1.5,
            1,
            "#ce753122",
          );
        const offset = ((i + j * 2) / 50) % 3;
        for (const y of [-10, 0, 15]) {
          c.beginPath();
          c.moveTo(i + 5, j + y);
          c.bezierCurveTo(
            i + 19,
            j + y + offset * 3,
            i + 31,
            j + y - 4,
            i + 45,
            j + y + 2,
          );
          c.strokeStyle = "#b6703438";
          c.lineWidth = 1;
          c.stroke();
        }
      }
    }
}
function treads(c: CanvasRenderingContext2D, g: Arena) {
  c.save();
  c.fillStyle = "#263543";
  for (const mark of g.tracks) {
    c.save();
    c.translate(mark.x, mark.y);
    c.rotate(mark.angle);
    c.globalAlpha = 0.17 * (1 - (g.time - mark.time) / 12);
    c.fillRect(-2, -19, 4, 8);
    c.fillRect(-2, 11, 4, 8);
    c.restore();
  }
  c.restore();
}
function ammunition(c: CanvasRenderingContext2D, g: Arena, t: Tank) {
  if (t.alive) {
    const y =
      t.y > g.height - 44 || g.walls.some((w) => touches(t.x, t.y + 35, 18, w))
        ? -48
        : 29;
    c.save();
    c.translate(t.x, t.y);
    box(c, -22, y, 44, 10, 4, ink);
    for (let i = 0; i < magazineSize; i++)
      box(c, -18 + i * 13, y + 2, 10, 6, 2, i < t.ammo ? white : "#476473");
    if (t.reload > 0)
      box(c, -19, y + 9, 38 * (1 - t.reload / reloadTime), 3, 1, "#ffbc46");
    c.restore();
  }
}
function trap(
  c: CanvasRenderingContext2D,
  m: Arena["mines"][number],
  time: number,
) {
  let { x, y } = m;
  if (m.flight !== undefined && m.flight > 0) {
    const u = m.flight / flightTime;
    dot(c, x, y, 65, "#ff45301c");
    ring(c, x, y, 65, "#ce4538", 2);
    ring(c, x, y, 65 * u, "#fff1bc", 3);
    label(c, "!", x, y, 28, "#bd3d30");
    x += ((m.fromX ?? x) - x) * u;
    y += ((m.fromY ?? y) - y) * u;
    dot(c, x, y, 11, "#28354a44");
    y -= Math.sin(u * Math.PI) * 90;
  } else if (m.life < 0.7) ring(c, x, y, 110, "#e74836", 3);
  dot(c, x, y, 14, ink);
  dot(c, x, y - 4, 12, m.owner.slot === 1 ? white : types[m.owner.id][1]);
  dot(c, x, y - 5, 8, ink);
  dot(c, x, y - 6, 5, time % 0.35 < 0.18 ? "#ff6445" : white);
}
function drawActors(c: CanvasRenderingContext2D, g: Arena, state: State) {
  const items = [];
  for (const w of g.walls) {
    for (let y = w.y; y < w.y + w.height; y += 50)
      items.push({ ...w, y, height: 50, depth: y + 25 });
  }
  for (const t of g.tanks) if (t.alive) items.push({ depth: t.y, tank: t });
  for (const item of items.sort((a, b) => a.depth - b.depth)) {
    if (item.tank) tank(c, item.tank, g, state);
    else if (g.chapter === 3 && !item.crate) basaltWall(c, item);
    else if (g.chapter && !item.crate) outdoorWall(c, item, g.chapter === 2);
    else wall(c, item);
  }
}
export function draw(
  g: Arena,
  state: State,
  fx: Particle[],
  arenaSource: Arena,
  online: boolean,
  guest: boolean,
  levels: number,
) {
  beginFrame(arenaSource);
  const c = screen;
  treads(c, g);
  for (const t of g.tanks) if (!t.alive) wreck(c, t, t === g.boss);
  hazards(c, g);
  for (const m of g.mines)
    if (!(m.flight !== undefined && m.flight > 0)) trap(c, m, g.time);
  drawActors(c, g, state);
  for (const t of g.players) ammunition(c, g, t);
  for (const z of g.zones)
    if (z.kind === "blast" && z.delay > 0) eruptionArc(c, z);
  if (state === "ready" && "discovery" in g && g.discovery) {
    const foe = g.tanks[g.players.length];
    c.save();
    c.setLineDash([12, 6]);
    ring(
      c,
      foe.x,
      foe.y - 6,
      42 + 3 * Math.sin(performance.now() * 0.005),
      types[foe.id][1],
      4,
    );
    c.restore();
  }
  for (const m of g.mines)
    if (m.flight !== undefined && m.flight > 0) trap(c, m, g.time);
  for (const s of g.shots) {
    dot(c, s.x + 3, s.y + 3, 6, "#34294540");
    for (let i = 4; i > 0; i--)
      dot(
        c,
        s.x - s.dx * i * 0.012,
        s.y - 9 - s.dy * i * 0.012,
        6 - i,
        "#fff9",
      );
    dot(c, s.x, s.y - 9, 7, ink);
    dot(c, s.x, s.y - 9, 5, s.owner.id ? types[s.owner.id][1] : "#7efaff");
    dot(c, s.x, s.y - 10, 3, white);
  }
  for (const f of fx) dot(c, f.x, f.y - 9, f.life * f.size, f.color);
  if (state === "ready") {
    for (const t of g.players) {
      const { x, y } = t;
      const tag = y < 85 ? y - 61 : y - 79;
      box(c, x - 25, tag, 50, 23, 6, white);
      label(
        c,
        online
          ? t.slot === Number(guest)
            ? "YOU"
            : t.slot
              ? "P2"
              : "P1"
          : t.slot
            ? "CPU"
            : "YOU",
        x,
        tag + 12,
        14,
        ink,
        true,
      );
      label(c, "▼", x, tag + 24, 12, white);
    }
    const x = g.mission ? g.width / 2 : g.player.x,
      y = g.mission ? g.height - 48 : g.player.y + 52;
    box(c, x - 107, y, 214, 34, 17, "#122b3dea");
    label(c, "Move or click to start", x, y + 17, 14, white, true);
  } else if (state !== "playing" && state !== "menu") {
    const last = state === "won" && g.index === levels - 1;
    const finish = state === "won" && (g.index + 1) % chapterLength === 0;
    box(c, 0, 0, g.width, g.height, 5, "#10223280");
    c.save();
    c.translate(g.width / 2 - 500, g.height / 2 - 275);
    box(c, 295, 201, 410, 158, 17, ink);
    box(c, 295, 194, 410, 158, 17, white);
    label(
      c,
      last
        ? "Campaign clear!"
        : finish
          ? "Chapter clear!"
          : { paused: "Paused", lost: "Tank down!", won: "Arena clear!" }[
              state
            ],
      500,
      246,
      36,
      ink,
    );
    label(
      c,
      guest
        ? "Waiting for host"
        : "Click to " +
            (last
              ? "return home"
              : finish
                ? `enter ${chapters[g.chapter + 1].name}`
                : { paused: "resume", lost: "retry", won: "continue" }[state]),
      500,
      304,
      18,
      ink,
      true,
    );
    c.restore();
  }
}

export function invalidateScenery() {
  backdrop = null;
}

export function beginFrame(source: Arena) {
  ensureScenery(source);
  const c = screen;
  c.resetTransform();
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.drawImage(scenery, 0, 0);
  c.setTransform(projection);
  return c;
}
