import type { Arena, Rect } from "../simulation/model.js";
import { box, dot } from "./primitives.js";
export function landscape(c: CanvasRenderingContext2D, g: Arena) {
  const jungle = g.chapter === 2;
  const { width: w, height: h } = g;
  box(c, -16, -10, w + 32, h + 33, 16, jungle ? "#162f39" : "#674332");
  box(c, -16, -16, w + 32, h + 33, 16, jungle ? "#617267" : "#bb8253");
  box(c, -12, -13, w + 24, h + 24, 13, jungle ? "#9baf85" : "#e5b87e");
  const light = c.createRadialGradient(
    w * 0.45,
    h * 0.35,
    50,
    w * 0.5,
    h * 0.5,
    w * 0.59,
  );
  light.addColorStop(0, jungle ? "#649b68" : "#c0d888");
  light.addColorStop(1, jungle ? "#286453" : "#82af67");
  box(c, 0, 0, w, h, 6, light);
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  let seed = 431 + g.index;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  if (jungle) {
    for (let x = 0; x < w; x += 50)
      for (let y = 0; y < h; y += 50) {
        if (rand() > 0.55) box(c, x + 1, y + 1, 48, 48, 7, "#bfdb9920");
        if (rand() > 0.91) {
          c.save();
          c.translate(x + 25, y + 25);
          c.rotate(Math.PI / 4);
          box(c, -13, -13, 26, 26, 2, "#17393026");
          box(c, -9, -9, 18, 18, 1, "#a9d48635");
          c.restore();
        }
      }
    for (let i = 0; i < 90; i++) {
      c.save();
      c.translate(rand() * w, rand() * h);
      c.rotate(rand() * 6.28);
      for (let n = 0; n < 6; n++) {
        c.rotate(1.047);
        c.beginPath();
        c.ellipse(0, 19, 7, 22, 0, 0, Math.PI * 2);
        c.fillStyle = "#123d382c";
        c.fill();
      }
      c.restore();
    }
  } else for (let i = 0; i < w; i += 100) box(c, i, 0, 50, h, 0, "#fffe9920");
  for (let n = 0; n < 850; n++) {
    const x = rand() * w,
      y = rand() * h;
    box(c, x, y, 3 + rand() * 7, 2, 1, n % 2 ? "#eafa9e44" : "#19462726");
    if (n % 7 === 0) grass(c, x, y, jungle ? "#20614666" : "#55813255");
    if (n % 22 === 0) {
      for (const [a, b] of [
        [-3, 0],
        [3, 0],
        [0, -3],
        [0, 3],
      ])
        dot(c, x + a, y + b, 2.6, jungle ? "#ffab78" : "#fffddc");
      dot(c, x, y, 2, "#ffcd4b");
    }
  }
  if (jungle)
    for (let x = 5; x < w; x += 37)
      for (const y of [0, h]) {
        c.save();
        c.translate(x, y);
        c.scale(1, y ? -1 : 1);
        for (let n = -1; n <= 1; n++) {
          c.beginPath();
          c.ellipse(n * 9, 6, 7, 12 + rand() * 10, -n * 0.65, 0, Math.PI * 2);
          c.fillStyle = n ? "#195843" : "#33814f";
          c.fill();
        }
        c.restore();
      }
  for (const { x, y, width, height } of g.pits) {
    box(c, x, y, width, height, 12, "#dad494");
    box(c, x + 2, y + 2, width - 4, height - 4, 11, "#226879");
    box(
      c,
      x + 3,
      y + 8,
      width - 6,
      height - 11,
      9,
      jungle ? "#24a698" : "#54b9ce",
    );
    for (let i = 0; i < (width * height) / 500; i++)
      box(
        c,
        x + 5 + rand() * (width - 26),
        y + 10 + rand() * (height - 16),
        8 + rand() * 9,
        2,
        1,
        "#edfff798",
      );
    dot(c, x + 16, y + 20, 9, "#83bf5d");
    dot(c, x + 23, y + 13, 4, "#fffac3");
  }
  for (const { x, y, width, height } of g.terrain) {
    box(c, x, y, width, height, 12, jungle ? "#996037" : "#4f843c");
    if (jungle) {
      box(c, x + 3, y + 3, width - 6, height - 6, 9, "#e49d39");
      for (let i = x + 25; i < x + width; i += 50)
        for (let j = y + 25; j < y + height; j += 50) {
          c.strokeStyle = "#fff399";
          c.lineWidth = 6;
          for (const k of [-6, 6]) {
            c.beginPath();
            c.moveTo(i - 10, j + k + 5);
            c.lineTo(i, j + k - 5);
            c.lineTo(i + 10, j + k + 5);
            c.stroke();
          }
        }
    } else
      for (let i = x + 8; i < x + width; i += 14)
        for (let j = y + 11; j < y + height; j += 13)
          grass(c, i + rand() * 4, j, rand() > 0.5 ? "#a6c954" : "#79b449");
  }
  c.restore();
}
function grass(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string | CanvasGradient,
) {
  c.beginPath();
  c.moveTo(x - 4, y);
  c.lineTo(x - 7, y - 8);
  c.lineTo(x - 1, y - 4);
  c.lineTo(x, y - 12);
  c.lineTo(x + 2, y - 4);
  c.lineTo(x + 7, y - 9);
  c.lineTo(x + 4, y);
  c.fillStyle = color;
  c.fill();
}
export function outdoorWall(
  c: CanvasRenderingContext2D,
  w: Rect & { crate?: boolean },
  jungle: boolean,
) {
  const { x, y, width, height } = w;
  box(c, x + 6, y + 5, width + 4, height, 7, "#10362255");
  for (let i = x; i < x + width; i += 50)
    for (let j = y; j < y + height; j += 50) {
      if (jungle) {
        box(c, i, j - 15, 50, 65, 6, "#364c45");
        box(c, i + 1, j - 15, 48, 61, 6, "#667664");
        box(c, i + 1, j - 18, 48, 49, 6, "#e1dcac");
        box(c, i + 3, j - 14, 44, 44, 5, "#b5ba92");
        box(c, i + 8, j - 9, 34, 33, 3, "#8e9c7e");
        box(c, i + 10, j - 7, 30, 29, 3, "#c4c69a");
        c.save();
        c.translate(i + 25, j + 7);
        c.rotate(Math.PI / 4);
        box(c, -7, -7, 14, 14, 1, "#85916e");
        box(c, -4, -4, 8, 8, 1, "#d4d3a7");
        c.restore();
        grass(c, i + 6, j + 31, "#5a883b");
      } else {
        box(c, i, j - 10, 50, 60, 8, "#29503a");
        box(c, i + 1, j - 14, 48, 56, 8, "#497b3f");
        box(c, i + 1, j - 17, 48, 48, 8, "#75a83f");
        for (let k = 0; k < 9; k++) {
          const a = i + 10 + 15 * (k % 3),
            b = j - 7 + 14 * Math.floor(k / 3);
          dot(c, a, b + 3, 10, "#568b34");
          dot(c, a, b, 10, (i + j + k) % 3 ? "#78b143" : "#8fbf51");
          dot(c, a - 3, b - 4, 3, "#b5d86b");
        }
      }
    }
}
