export function $(selector: string) {
  return element(selector, HTMLElement);
}
export function element<T extends Element>(
  selector: string,
  kind: { new (): T },
): T {
  const element = document.querySelector(selector);
  if (!(element instanceof kind))
    throw Error(`Missing or invalid UI element: ${selector}`);
  return element;
}
export function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Bankshot requires Canvas 2D");
  return ctx;
}
export const canvas = element("canvas", HTMLCanvasElement);
export const screen = context(canvas);
export const scenery = document.createElement("canvas");
scenery.width = canvas.width;
scenery.height = canvas.height;
export const projection = new DOMMatrix([2, 0, 0, 2, 40, 40]);
export function resize(width: number, height: number, scale: number) {
  const w = Math.round(width * scale),
    h = Math.round(height * scale);
  if (canvas.width === w && canvas.height === h) return false;
  canvas.width = scenery.width = w;
  canvas.height = scenery.height = h;
  projection.a = w / width;
  projection.d = h / height;
  projection.e = 20 * projection.a;
  projection.f = 20 * projection.d;
  return true;
}
