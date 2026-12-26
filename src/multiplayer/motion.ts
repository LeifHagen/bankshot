import type { Arena, Input, Point, Shell, Tank } from "../simulation/model.js";
import type { Motion } from "./session.js";
import type { Frame } from "./protocol.js";
import { clamp, distance, touches } from "../simulation/geometry.js";
import { move, canOccupy } from "../simulation/arena.js";
type World = Arena & { motion?: Motion | null };
const snapshotInterval = 1 / 30;
export function rememberMotion(
  g: World,
  state: string,
  packet: Frame,
  shots: Shell[],
  now: number,
) {
  if (
    packet.state !== "playing" ||
    state !== "playing" ||
    packet.time <= g.time ||
    packet.time - g.time > 0.15
  )
    g.motion = null;
  if (packet.state !== "playing") return;
  const offset = packet.time - now / 1000;
  const motion: Motion = (g.motion ??= {
    offset,
    arrived: now,
    fresh: true,
    error: { x: 0, y: 0 },
    frames: [],
    inputs: [],
  });
  motion.arrived = now;
  motion.stamp = packet.stamp;
  motion.fresh = true;
  // Anchor playback to the least delayed recent packet, not the last arrival.
  motion.offset = Math.max(offset, motion.offset - 0.00025);
  motion.frames.push({
    time: packet.time,
    tanks: packet.tanks,
    shots: new Map(shots.map((s) => [s.serial, s])),
  });
  if (motion.frames.length > 5) motion.frames.shift();
}
// Replay only movement since the echoed guest timestamp. Never predict combat or write to the host snapshot.
function predictDriver(
  g: Arena,
  input: Input,
  t: Tank,
  now: number,
  m: Motion,
) {
  const until = Math.min(now, m.arrived + 160);
  const previous = m.driver;
  const dt = clamp((until - (m.lastDraw ?? until)) / 1000, 0, 0.05);
  m.lastDraw = until;
  const { dx, dy } = input;
  if (m.inputs.at(-1)?.at !== until) m.inputs.push({ at: until, dx, dy });
  while (m.inputs.length > 1 && m.inputs[1].at <= until - 160) m.inputs.shift();
  const world = { ...g, tanks: g.tanks.slice(), tracks: [] };
  const local = { ...t };
  world.tanks[1] = local;
  function drive(command: Pick<Input, "dx" | "dy">, seconds: number) {
    while (seconds > 0) {
      const step = Math.min(seconds, 1 / 120);
      move(world, local, command.dx, command.dy, step);
      seconds -= step;
    }
  }
  if (m.fresh) {
    const start = clamp(m.stamp ?? m.arrived, until - 160, until);
    for (let i = 0; i < m.inputs.length; i++) {
      const command = m.inputs[i];
      const end = m.inputs[i + 1]?.at ?? until;
      drive(command, (end - Math.max(start, command.at)) / 1000);
    }
    m.fresh = false;
    if (previous && distance(previous, local) < 45) {
      const expected = { x: local.x, y: local.y };
      Object.assign(local, previous);
      drive(input, dt);
      m.error = { x: expected.x - local.x, y: expected.y - local.y };
    } else m.error = { x: 0, y: 0 };
  } else if (previous) {
    Object.assign(local, previous);
    drive(input, dt);
  }
  const ease = 1 - Math.exp(-dt * 16);
  for (const axis of ["x", "y"] as const) {
    const delta = m.error[axis] * ease;
    const point = { x: local.x, y: local.y };
    point[axis] += delta;
    if (canOccupy(world, local, point.x, point.y)) local[axis] += delta;
    m.error[axis] -= delta;
  }
  if (!canOccupy(world, local, local.x, local.y)) Object.assign(local, t);
  m.driver = { x: local.x, y: local.y, angle: local.angle };
  return local;
}
export function interpolate(
  g: World,
  input: Input,
  state: string,
  now: number,
) {
  if (!g.motion || state !== "playing") return g;
  const motion = g.motion;
  const { frames, offset } = motion;
  const time = clamp(
    now / 1000 + offset - snapshotInterval,
    frames[0].time,
    g.time + 0.06,
  );
  const extra = Math.max(0, time - g.time);
  while (frames.length > 2 && frames[1].time <= time) frames.shift();
  const [a, b = a] = frames;
  const u = b === a ? 1 : clamp((time - a.time) / (b.time - a.time), 0, 1);
  const blend = <T extends Point>(from: Point, to: Point, obj: T) => ({
    ...obj,
    x: from.x + (to.x - from.x) * u,
    y: from.y + (to.y - from.y) * u,
  });
  const tanks = g.tanks.map((t, i) => {
    if (!t.alive) return t;
    if (i === 1) {
      let local;
      if (
        Number.isFinite(motion.stamp) ||
        motion.driver ||
        input.dx ||
        input.dy
      )
        local = predictDriver(g, input, t, now, motion);
      else {
        const lead = clamp(now / 1000 + offset - g.time, 0, snapshotInterval);
        const x = t.x + (t.vx || 0) * lead,
          y = t.y + (t.vy || 0) * lead;
        local = canOccupy(g, t, x, y) ? { ...t, x, y } : { ...t };
      }
      local.aim = Math.atan2(input.y - local.y, input.x - local.x);
      return local;
    }
    const from = a.tanks[i],
      to = b.tanks[i];
    if (distance(from, to) > 45 || distance(to, t) > 45) return t;
    const pose = blend(from, to, t);
    if (extra > 0 && b.time > a.time) {
      const k = extra / (b.time - a.time);
      const x = to.x + (to.x - from.x) * k,
        y = to.y + (to.y - from.y) * k;
      if (canOccupy(g, t, x, y)) {
        pose.x = x;
        pose.y = y;
      }
    }
    const turn = to.aim - from.aim;
    if (!t.locked)
      pose.aim = from.aim + Math.atan2(Math.sin(turn), Math.cos(turn)) * u;
    return pose;
  });
  const shots = g.shots.map((s) => {
    if (extra > 0) {
      const x = s.x + s.dx * extra,
        y = s.y + s.dy * extra;
      if (
        x >= 5 &&
        y >= 5 &&
        x <= g.width - 5 &&
        y <= g.height - 5 &&
        !g.walls.some((w) => touches(x, y, 5, w))
      )
        return { ...s, x, y };
      return s;
    }
    const from = a.shots.get(s.serial),
      to = b.shots.get(s.serial);
    if (!to) return s;
    if (!from || from.banks !== to.banks) return to;
    return blend(from, to, s);
  });
  // Animate up to impact locally, but wait for the host to trigger the landing.
  const elapsed = clamp(now / 1000 + offset - g.time, 0, 0.1);
  const mines = g.mines.map((m) =>
    m.flight !== undefined && m.flight > 0
      ? { ...m, flight: Math.max(0.0001, m.flight - elapsed) }
      : m,
  );
  const zones = g.zones.map((z) => {
    if (z.kind !== "blast") return z;
    return z.delay > 0
      ? { ...z, delay: Math.max(0.0001, z.delay - elapsed) }
      : { ...z, life: Math.max(0, z.life - elapsed) };
  });
  return {
    ...g,
    time,
    mines,
    zones,
    tanks,
    players: tanks.slice(0, 2),
    player: tanks[0],
    boss: g.boss ? tanks[2] : null,
    shots,
  };
}
