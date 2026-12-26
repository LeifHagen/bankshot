import type { Input, Point, Shell } from "../simulation/model.js";
import type { Frame } from "./protocol.js";
export interface Metrics {
  next: number;
  probe: number | null;
  echo: number | null;
  receivedAt: number;
  rtt: number | null;
  jitter: number | null;
  last: number | null;
}
export interface Session {
  role: "" | "host" | "join";
  online: boolean;
  peer: RTCPeerConnection | null;
  channel: RTCDataChannel | null;
  socket: WebSocket | null;
  serial: number;
  received: number;
  paired: boolean;
  round: number;
  remote: (Input & { stamp: number | null }) | null;
  events: Frame["events"];
  lastSend: number;
  lastHeard: number;
  active: boolean;
  links: string[];
  compact: boolean;
  metrics: Metrics;
  sentState?: Frame["state"];
}
export interface Motion {
  offset: number;
  arrived: number;
  stamp?: number | null;
  fresh: boolean;
  lastDraw?: number;
  error: Point;
  driver?: Point & { angle: number };
  inputs: { dx: number; dy: number; at: number }[];
  frames: { time: number; tanks: Frame["tanks"]; shots: Map<number, Shell> }[];
}
