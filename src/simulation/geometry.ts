import type { Point, Rect } from "./model.js";

export const distance = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, a.y - b.y);
export const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(v, max));
export function touches(x: number, y: number, r: number, w: Rect) {
  return (
    Math.hypot(
      x - clamp(x, w.x, w.x + w.width),
      y - clamp(y, w.y, w.y + w.height),
    ) < r
  );
}
export function clearPath(a: Point, b: Point, obstacles: Rect[], r: number) {
  return !obstacles.some((w) => {
    let near = 0,
      far = 1;
    for (const axis of ["x", "y"] as const) {
      const low = w[axis] - r,
        high = w[axis] + (axis === "x" ? w.width : w.height) + r;
      const delta = b[axis] - a[axis];
      if (delta === 0) {
        if (a[axis] < low || a[axis] > high) return false;
        continue;
      }
      const start = (low - a[axis]) / delta,
        end = (high - a[axis]) / delta;
      near = Math.max(near, Math.min(start, end));
      far = Math.min(far, Math.max(start, end));
    }
    return near <= far;
  });
}
