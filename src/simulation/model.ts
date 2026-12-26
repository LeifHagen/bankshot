import type { Mission } from "../campaign/types.js";
export interface Point {
  x: number;
  y: number;
}
export interface Rect extends Point {
  width: number;
  height: number;
}
export interface Input extends Point {
  dx: number;
  dy: number;
  fire: boolean;
  mine: boolean;
}
export type Emit = (
  kind: "fire" | "hit" | "boom" | "ping" | "lob" | "eruption",
  x: number,
  y: number,
  color: string,
) => void;
export interface Tank extends Point {
  id: number;
  slot: number | null;
  hp: number;
  maxHp: number;
  radius: number;
  alive: boolean;
  aim: number;
  angle: number;
  vx: number;
  vy: number;
  flash: number;
  tread: number;
  recoil: number;
  ammo: number;
  reload: number;
  mine: number;
  cool: number;
  phase: number;
  burst: number;
  locked: boolean;
  dash: number;
  dodge: number;
  dx: number;
  dy: number;
  focus?: Tank;
  reevaluate?: number;
  target?: Point;
  repath?: number;
  destination?: Point | null;
  charging?: boolean;
  shield?: boolean;
  recovering?: boolean;
  lanes?: number[];
  attack?: "fan" | "track" | "recover" | "hunt" | "strike" | "ram" | "shot";
  nextShot?: boolean;
  mark?: Tank;
  waypoint?: Point | null;
  plan?: Input;
  planUntil?: number;
  nextMine?: number;
  fireAt?: number;
}
export interface Shell extends Point {
  serial: number;
  dx: number;
  dy: number;
  owner: Tank;
  banks: number;
  armed: boolean;
  travel: number;
  nextEmber: number;
  dead?: boolean;
}
type Mine = Point & {
  owner: Tank;
  life: number;
  arm: number;
  flight?: number;
  fromX?: number;
  fromY?: number;
};
type Zone = Point & { radius: number; delay: number; life: number } & (
    | { kind: "ember" }
    | { kind: "blast"; fromX: number; fromY: number; color: string }
  );
export interface Arena {
  index: number;
  enemySpeed: number;
  chapter: number;
  width: number;
  height: number;
  mission: Mission | null;
  challenge: boolean;
  players: Tank[];
  tanks: Tank[];
  player: Tank;
  boss: Tank | null;
  terrain: Rect[];
  pits: Rect[];
  walls: (Rect & { crate: boolean })[];
  shotSerial: number;
  shots: Shell[];
  mines: Mine[];
  tracks: (Point & { angle: number; time: number })[];
  zones: Zone[];
  time: number;
}
