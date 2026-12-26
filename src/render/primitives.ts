export const ink = "#25304a",
  white = "#fff9df";

export function box(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string | CanvasGradient,
) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fillStyle = color;
  c.fill();
}
export function dot(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient,
) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}
export function ring(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient,
  width = 2,
) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
export function label(
  c: CanvasRenderingContext2D,
  str: string,
  x: number,
  y: number,
  size: number,
  color: string | CanvasGradient,
  mono = false,
) {
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = `900 ${size}px ${mono ? "monospace" : "Arial, sans-serif"}`;
  c.fillStyle = color;
  c.fillText(str, x, y);
}
export function star(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient,
) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      radius = i % 2 ? r * 0.48 : r;
    c.lineTo(x + Math.sin(a) * radius, y - Math.cos(a) * radius);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
}
