import * as z from 'zod/mini'

import { duoMaps } from '../campaign/index.ts'
import { tileSize } from '../simulation/rules.ts'
import { protocolVersion } from './constants.ts'

// Field order is part of v1. Older peers omit the version and may send objects instead of rows.
const n = z.number(),
  b = z.boolean(),
  optional = z.optional(n)
const xy = { x: n, y: n }
const tank = {
  ...xy,
  angle: n,
  aim: n,
  alive: b,
  hp: n,
  flash: n,
  recoil: n,
  locked: b,
  charging: z.optional(b),
  shield: z.optional(b),
  cool: n,
  burst: n,
  attack: z.optional(
    z.enum(['fan', 'track', 'recover', 'hunt', 'strike', 'ram', 'shot']),
  ),
  lanes: z.optional(z.array(n).check(z.maxLength(5))),
  destination: z.nullish(z.object(xy)),
  mine: n,
  ammo: n,
  reload: n,
  vx: optional,
  vy: optional,
  tread: n,
}
const shot = { serial: n, owner: z.int(), ...xy, dx: n, dy: n, banks: n }
const mine = {
  owner: z.int(),
  ...xy,
  fromX: optional,
  fromY: optional,
  flight: optional,
  life: n,
}
const dimension = z.int().check(z.positive(), z.maximum(2000))
const wall = {
  x: z.int(),
  y: z.int(),
  width: dimension,
  height: dimension,
  crate: b,
}
const zone = {
  kind: z.enum(['blast', 'ember']),
  ...xy,
  radius: dimension,
  delay: n,
  life: n,
  fromX: optional,
  fromY: optional,
  color: z.optional(z.string()),
}
const fields = {
  tanks: Object.keys(tank),
  shots: Object.keys(shot),
  mines: Object.keys(mine),
  walls: Object.keys(wall),
  zones: Object.keys(zone),
}
const common = {
  v: z.optional(z.literal(protocolVersion)),
  seq: z.int().check(z.positive()),
  round: z.int().check(z.positive()),
  stamp: z.nullish(n),
  probe: optional,
  echo: optional,
  wait: optional,
  compact: z.optional(z.literal(1)),
}
const command = z.object({
  ...common,
  type: z.literal('input'),
  ...xy,
  dx: n,
  dy: n,
  fire: b,
  mine: b,
  pause: z.optional(b),
})
const frame = z.object({
  ...common,
  type: z.literal('frame'),
  state: z.enum(['ready', 'playing', 'paused', 'lost', 'won']),
  index: z.int(),
  time: n,
  tanks: z.array(z.object(tank)),
  shots: z.array(z.object(shot)),
  mines: z.array(z.object(mine)),
  walls: z.array(z.object(wall)),
  zones: z.array(
    z.union([
      z.object({
        ...zone,
        kind: z.literal('blast'),
        fromX: n,
        fromY: n,
        color: z.string(),
      }),
      z.object({ ...zone, kind: z.literal('ember') }),
    ]),
  ),
  events: z
    .array(
      z.tuple([
        z.enum(['hit', 'fire', 'boom', 'ping', 'lob', 'eruption']),
        n,
        n,
        z.string(),
      ]),
    )
    .check(z.maxLength(64)),
})
export type Command = z.infer<typeof command>
export type Frame = z.infer<typeof frame>
export type Outbound = Omit<Command, 'seq'> | Omit<Frame, 'seq'>
export type Probe = Pick<Command, 'probe' | 'echo' | 'wait'>
export function packFrame(packet: Omit<Frame, 'seq'>) {
  const rows = (items: Record<string, unknown>[], keys: string[]) =>
    items.map((item) => keys.map((key) => item[key]))
  return {
    ...packet,
    compact: 1,
    tanks: rows(packet.tanks, fields.tanks),
    shots: rows(packet.shots, fields.shots),
    mines: rows(packet.mines, fields.mines),
    walls: rows(packet.walls, fields.walls),
    zones: rows(packet.zones, fields.zones),
  }
}
function unpack(rows: unknown, keys: string[]) {
  if (!Array.isArray(rows)) return
  const items = []
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== keys.length) return
    const item: Record<string, unknown> = {}
    for (const [i, key] of keys.entries()) item[key] = row[i] ?? undefined
    items.push(item)
  }
  return items
}
export function parseGameplay(raw: unknown, guest: boolean) {
  if (!guest) return z.safeParse(command, raw).data
  if (
    !raw ||
    typeof raw !== 'object' ||
    !('type' in raw) ||
    raw.type !== 'frame'
  )
    return
  const data =
    'compact' in raw && raw.compact === 1
      ? {
          ...raw,
          tanks: unpack('tanks' in raw && raw.tanks, fields.tanks),
          shots: unpack('shots' in raw && raw.shots, fields.shots),
          mines: unpack('mines' in raw && raw.mines, fields.mines),
          walls: unpack('walls' in raw && raw.walls, fields.walls),
          zones: unpack('zones' in raw && raw.zones, fields.zones),
        }
      : raw
  const packet = z.safeParse(frame, data).data
  if (!packet) return
  const map = duoMaps[packet.index]
  if (!map || packet.tanks.length !== map.spawns.length + map.enemies.length)
    return
  const invalid = ({ owner }: { owner: number }) =>
    owner < 0 || owner >= packet.tanks.length
  if (packet.shots.some(invalid) || packet.mines.some(invalid)) return
  if (
    packet.walls.length > map.walls.length ||
    packet.walls.some(
      (w) =>
        w.x < 0 ||
        w.y < 0 ||
        w.x + w.width > map.cols * tileSize ||
        w.y + w.height > map.rows * tileSize,
    )
  )
    return
  return packet
}
const control = z.union([
  z.object({
    type: z.literal('welcome'),
    code: z.optional(z.string()),
    links: z.optional(z.array(z.string())),
  }),
  z.object({ type: z.enum(['paired', 'left']) }),
  z.object({
    type: z.literal('signal'),
    relay: z.optional(b),
    description: z.optional(
      z.object({ type: z.enum(['offer', 'answer']), sdp: z.string() }),
    ),
  }),
])
export type Signal = Extract<z.infer<typeof control>, { type: 'signal' }>
export function parseControl(value: unknown) {
  return z.safeParse(control, value).data
}
export function readMessage(data: unknown): unknown {
  if (typeof data !== 'string' || data.length > 256 * 1024) return
  try {
    return JSON.parse(data)
  } catch {
    return
  }
}
