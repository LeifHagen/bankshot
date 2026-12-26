import { at } from '../at.ts'
import type { Mission, Spawn, Tile } from './types.ts'
import type { UnitId } from './unit-id.ts'
type Pair = [number, number, number, number, number?]
type Ground = [number, number | null, number, number, number?]
import { chapters } from './chapters.ts'
// Upper/lower lanes share a footprint. Optional fifth coordinate offsets the lower piece.
export const duoMaps: Mission[] = []
function duoChapter(chapter: number) {
  const { cols, rows } = at(chapters, chapter),
    mid = (rows - 1) / 2
  const pair = (pieces: Pair[]): Tile[] =>
    pieces.flatMap<Tile>(([x, y, w, h, lower = x]) => [
      [x, y, w, h],
      [lower, rows - y - h, w, h],
    ])
  return function add(
    name: string,
    brief: string,
    starts: [number, number][],
    lanes: Pair[],
    center: [number, number, number?][],
    water: Ground[],
    ground: Ground[],
    guards: [UnitId, UnitId, number, number, number?][],
    flankers: Spawn[] = [],
  ) {
    const spawns = starts.map<Spawn>(([x, y]) => [0, x, y])
    const enemies = guards.flatMap<Spawn>(([a, b, x, y, lower = x]) => [
      [a, x, y],
      [b, lower, rows - 1 - y],
    ])
    enemies.push(...flankers)
    const waist = center.map<Tile>(([x, w, height = 1]) => [
      x,
      mid - (height - 1) / 2,
      w,
      height,
    ])
    const rectangles = (pieces: Ground[]): Tile[] =>
      pieces.flatMap<Tile>(([x, y, w, h, lower]) =>
        y === null
          ? [[x, mid - (h - 1) / 2, w, h]]
          : pair([[x, y, w, h, lower ?? x]]),
      )
    duoMaps.push({
      name,
      brief,
      spawns,
      enemies,
      walls: [...pair(lanes), ...waist],
      pits: rectangles(water),
      terrain: rectangles(ground),
      chapter,
      cols,
      rows,
    })
  }
}
const toy = duoChapter(0)
const yard = duoChapter(1)
export const ruins = duoChapter(2)
export const rift = duoChapter(3)

toy(
  'Bookends',
  'Hold one lane each. Fire across the center gap.',
  [
    [2, 2],
    [2, 8],
  ],
  [
    [6, 1, 1, 3],
    [13, 3, 3, 1],
  ],
  [[9, -2]],
  [],
  [],
  [
    [1, 1, 17, 1],
    [1, 1, 10, 3],
  ],
)
toy(
  'Skipping Stones',
  'Bait a dodge toward the other gun.',
  [
    [2, 3],
    [2, 7],
  ],
  [
    [5, 2, 3, 1, 7],
    [12, 1, 1, 3, 14],
  ],
  [
    [3, 4],
    [15, -2],
  ],
  [[9, null, 2, 3]],
  [],
  [
    [2, 2, 16, 2],
    [1, 1, 10, 1],
  ],
)
toy(
  'Wind-up Chase',
  'Draw the hounds past your partner’s firing lane.',
  [
    [2, 2],
    [17, 8],
  ],
  [
    [6, 0, 1, 4, 13],
    [11, 3, -2, 1, 7],
  ],
  [[8, 4]],
  [[3, 4, 3, 1, 14]],
  [],
  [
    [7, 7, 15, 1, 4],
    [1, 2, 9, 2, 10],
  ],
)
toy(
  'Paper Planes',
  'Use the long rails to bank around the towers.',
  [
    [1, 5],
    [3, 5],
  ],
  [
    [6, 2, 1, 2],
    [14, 1, 1, 3],
  ],
  [[10, -1, 5]],
  [[12, 3, 1, 1]],
  [],
  [
    [3, 3, 17, 2],
    [1, 2, 9, 1],
  ],
  [[1, 18, 5]],
)
toy(
  'Drawbridge',
  'Blow the center gates or take the long way around.',
  [
    [2, 1],
    [2, 9],
  ],
  [
    [5, 1, 1, 2],
    [5, 3, -1, 1],
    [14, 1, 1, 4],
  ],
  [
    [5, 1, 3],
    [10, -1, 3],
  ],
  [[8, 2, 3, 1]],
  [],
  [
    [4, 2, 12, 3],
    [1, 1, 17, 1],
  ],
  [[7, 8, 5]],
)
toy(
  'Marble Run',
  'Keep moving as the center fills with mines.',
  [
    [3, 3],
    [16, 7],
  ],
  [
    [7, 1, 4, 1, 9],
    [13, 3, 1, 2, 6],
  ],
  [[9, 2]],
  [[3, 4, 3, 1, 14]],
  [],
  [
    [5, 4, 17, 2, 2],
    [2, 1, 11, 3, 8],
  ],
  [[3, 12, 5]],
)
toy(
  'Split Decision',
  'Shoot down the middle while your partner closes from the side.',
  [
    [1, 1],
    [2, 7],
  ],
  [
    [5, 3, 4, 1, 4],
    [12, 1, 1, 3, 14],
  ],
  [
    [8, -2],
    [16, 2],
  ],
  [[10, 2, 1, 2]],
  [],
  [
    [6, 6, 18, 1],
    [2, 4, 9, 2],
    [1, 1, 15, 4],
  ],
)
toy(
  'Spring Loaded',
  'Stay off the rails when Jack winds up.',
  [
    [2, 2],
    [17, 8],
  ],
  [
    [6, 2, 2, 2, 12],
    [11, 1, 3, 1, 6],
  ],
  [
    [4, -2],
    [14, -2],
  ],
  [[9, null, 2, 3]],
  [],
  [
    [15, 15, 17, 1, 2],
    [7, 2, 9, 2, 10],
  ],
  [[4, 12, 5]],
)
toy(
  'Pencil Case',
  'Breach the two dividers to reunite.',
  [
    [2, 3],
    [2, 7],
  ],
  [
    [7, 1, 1, 3, 11],
    [15, 2, 2, 1],
  ],
  [
    [0, 4],
    [4, -2],
    [6, 6],
    [12, -2],
  ],
  [[13, 3, 1, 2]],
  [],
  [
    [4, 3, 18, 3],
    [7, 7, 10, 1, 8],
    [1, 5, 14, 1],
  ],
)
toy(
  'Twin Castles',
  'Clear the corner sentries before attacking the keep.',
  [
    [1, 5],
    [18, 5],
  ],
  [
    [4, 2, 2, 2, 14],
    [14, 2, 2, 2, 4],
    [8, 3, -4, 1],
  ],
  [[9, 2]],
  [],
  [],
  [
    [5, 5, 10, 1],
    [6, 6, 2, 1, 17],
    [3, 4, 17, 1, 2],
  ],
  [[7, 7, 5]],
)
toy(
  'Tin Soldiers',
  'One tank covers the crossing; the other clears the back row.',
  [
    [2, 2],
    [3, 9],
  ],
  [
    [5, 1, 1, 4, 7],
    [12, 3, 4, 1, 11],
  ],
  [
    [9, -2],
    [17, 1, 3],
  ],
  [[9, 1, 2, 2]],
  [],
  [
    [15, 3, 18, 2],
    [4, 1, 13, 1],
    [2, 2, 8, 3, 10],
  ],
  [[7, 14, 5]],
)
toy(
  'Pin Cushion',
  'Fight from opposite ends of the pinwheel.',
  [
    [2, 1],
    [17, 9],
  ],
  [
    [5, 2, 5, 1, 10],
    [13, 1, 1, 4, 6],
  ],
  [[8, -4]],
  [[2, 4, 4, 1, 14]],
  [],
  [
    [6, 5, 18, 1, 1],
    [7, 7, 11, 2, 8],
    [4, 15, 9, 4, 10],
  ],
  [[3, 16, 5]],
)
toy(
  'Last Recess',
  'Open the center only when both flanks are safe.',
  [
    [2, 3],
    [2, 7],
  ],
  [
    [5, 1, 3, 1],
    [9, 2, 1, 2],
    [15, 0, 1, 4],
  ],
  [
    [6, 2],
    [9, -1, 3],
    [13, -2],
  ],
  [[11, 3, 2, 1]],
  [],
  [
    [15, 15, 17, 2],
    [5, 3, 13, 1],
    [7, 7, 7, 3],
    [4, 6, 16, 4],
  ],
  [[2, 18, 5]],
)
toy(
  'Toybox Riot',
  'Clear a lane together before splitting up.',
  [
    [2, 2],
    [2, 8],
  ],
  [
    [5, 2, 1, 3],
    [10, 1, 1, 3],
    [15, 3, 2, 1],
  ],
  [
    [8, -1, 3],
    [13, 1, 3],
  ],
  [[11, null, 1, 3]],
  [],
  [
    [7, 7, 7, 1],
    [2, 2, 8, 3],
    [1, 1, 12, 1],
    [4, 15, 14, 2],
    [5, 3, 17, 1],
    [6, 1, 18, 4],
    [1, 1, 11, 2],
    [2, 4, 6, 4],
  ],
  [
    [1, 16, 5],
    [1, 10, 5],
  ],
)
toy(
  'Royal Fork',
  'Keep the King between you. His bank shots threaten both sides.',
  [
    [2, 2],
    [17, 8],
  ],
  [
    [5, 2, 2, 1, 13],
    [13, 2, 2, 1, 5],
    [9, 1, -2, 1],
  ],
  [
    [4, -1, 3],
    [15, -1, 3],
  ],
  [
    [7, null, 1, 3],
    [12, null, 1, 3],
  ],
  [],
  [],
  [[12, 10, 5]],
)

yard(
  'Open Season',
  'Draw the charge across the pond, then strike from behind.',
  [
    [2, 3],
    [2, 9],
  ],
  [
    [6, 2, 1, 3],
    [16, 3, 3, 1],
  ],
  [[11, -2]],
  [[8, null, 2, 3]],
  [[13, 1, 2, 3]],
  [
    [8, 8, 12, 3],
    [1, 2, 21, 1],
    [4, 1, 20, 5],
  ],
)
yard(
  'Back Gate',
  'Cut through the hedges to cover your partner.',
  [
    [2, 2],
    [21, 10],
  ],
  [
    [5, 0, 1, 3, 18],
    [5, 3, -1, 2, 18],
    [13, 2, 3, 1, 8],
  ],
  [
    [5, 1, 3],
    [18, 1, 3],
  ],
  [[11, null, 2, 3]],
  [[7, 4, 3, 2, 14]],
  [
    [8, 7, 20, 2, 3],
    [4, 3, 10, 1, 13],
    [1, 1, 16, 4, 7],
  ],
)
yard(
  'Dew Point',
  'Use the pond as a firing lane, not cover.',
  [
    [1, 5],
    [1, 7],
  ],
  [
    [6, 2, 4, 1],
    [15, 1, 1, 3],
    [19, 4, -2, 1],
  ],
  [[4, 2]],
  [[8, null, 7, 5]],
  [[16, 3, 2, 3]],
  [
    [6, 6, 22, 2],
    [2, 8, 12, 2],
    [1, 4, 18, 1],
  ],
  [[3, 20, 6]],
)
yard(
  'Gatekeepers',
  'Flank a shield while it faces your partner.',
  [
    [2, 2],
    [21, 10],
  ],
  [
    [6, 3, 3, 1, 15],
    [16, 1, 1, 3, 7],
  ],
  [[10, -4]],
  [
    [4, null, 2, 3],
    [18, null, 2, 3],
  ],
  [[10, 1, 4, 2]],
  [
    [9, 9, 12, 4],
    [8, 8, 20, 2, 3],
    [2, 3, 10, 3, 13],
  ],
)
yard(
  'Dog Run',
  'Plant mines at the exits of the tall grass.',
  [
    [2, 4],
    [2, 8],
  ],
  [
    [5, 2, 5, 1, 6],
    [13, 4, 1, 2, 15],
    [18, 1, 1, 4],
  ],
  [
    [4, 5],
    [9, -2],
  ],
  [[14, 1, 2, 2]],
  [
    [6, 3, 4, 3],
    [19, 4, 3, 2],
  ],
  [
    [7, 7, 11, 5],
    [8, 8, 16, 3],
    [4, 5, 21, 1],
  ],
  [[9, 20, 6]],
)
yard(
  'Two Sheds',
  'Take opposite paths through the paired doors.',
  [
    [1, 6],
    [22, 6],
  ],
  [
    [6, 1, 1, 3],
    [6, 4, -1, 1],
    [17, 1, 1, 3],
    [17, 4, -1, 1],
  ],
  [
    [6, 1, 3],
    [17, 1, 3],
    [11, 2],
  ],
  [[9, 2, 2, 2, 13]],
  [[2, 1, 3, 2, 19]],
  [
    [8, 8, 13, 1, 10],
    [6, 6, 3, 2, 20],
    [3, 4, 20, 3, 3],
    [9, 9, 12, 4],
  ],
)
yard(
  'Waterworks',
  'Thread the rotating jets and take out the sprinklers.',
  [
    [2, 2],
    [2, 10],
  ],
  [
    [5, 3, 3, 1],
    [11, 2, 1, 3],
    [18, 2, 1, 3],
  ],
  [[14, -2]],
  [[9, null, 1, 3]],
  [[15, 2, 2, 3]],
  [
    [16, 16, 14, 1],
    [8, 2, 21, 4],
    [1, 3, 8, 1],
  ],
  [[9, 20, 6]],
)
yard(
  'Mower Tracks',
  'Cover one another through three long cuts.',
  [
    [1, 1],
    [2, 11],
  ],
  [
    [4, 3, 9, 1, 7],
    [17, 3, 4, 1],
  ],
  [
    [6, -2],
    [13, 3],
  ],
  [[10, null, 1, 3]],
  [
    [4, 1, 5, 2],
    [17, 4, 3, 2],
  ],
  [
    [9, 8, 15, 1],
    [1, 6, 22, 2],
    [7, 7, 12, 5],
    [16, 3, 19, 1],
  ],
)
yard(
  'Koi Patrol',
  'Fight across the water to keep both banks clear.',
  [
    [2, 4],
    [21, 8],
  ],
  [
    [4, 2, 4, 1, 16],
    [14, 3, -2, 1, 8],
    [19, 4, 1, 3, 4],
  ],
  [],
  [[11, null, 2, 9]],
  [[6, 5, 3, 1, 15]],
  [
    [5, 4, 15, 1, 8],
    [8, 8, 21, 2, 2],
    [9, 9, 9, 4, 14],
    [16, 2, 6, 4, 17],
  ],
)
yard(
  'Garden Party',
  'Catch the rams as they round the flower beds.',
  [
    [2, 3],
    [2, 9],
  ],
  [
    [6, 1, 2, 3, 8],
    [13, 2, 3, 1],
    [17, 4, 2, 2],
  ],
  [
    [5, -2],
    [11, 2, 3],
  ],
  [[20, 1, 1, 4]],
  [[8, 4, 3, 2]],
  [
    [8, 8, 15, 4],
    [7, 3, 10, 2, 11],
    [16, 16, 22, 3],
    [6, 5, 18, 1],
  ],
  [[9, 21, 6]],
)
yard(
  'Latchkey',
  'Breach the hedge to create a crossfire.',
  [
    [2, 2],
    [21, 10],
  ],
  [
    [5, 3, 3, 1, 16],
    [11, 1, 1, 3],
    [11, 4, -1, 1],
    [17, 1, 1, 3, 6],
  ],
  [[11, 1, 3]],
  [[7, 5, 3, 1, 13]],
  [[13, 2, 3, 2, 7]],
  [
    [8, 8, 9, 2, 14],
    [6, 3, 22, 2, 1],
    [16, 9, 14, 5, 9],
    [7, 7, 19, 4, 4],
  ],
  [[5, 16, 6]],
)
yard(
  'Fence Jump',
  'Split the enemy line at the narrow ends of the pond.',
  [
    [2, 5],
    [3, 7],
  ],
  [
    [6, 1, 1, 4],
    [9, 4, -2, 1],
    [16, 3, 1, 3],
    [20, 2, 2, 1],
  ],
  [[4, 1]],
  [[12, null, 2, 7]],
  [
    [7, 1, 4, 2],
    [18, 4, 2, 2],
  ],
  [
    [9, 9, 15, 2],
    [8, 8, 10, 3],
    [5, 4, 22, 4],
    [16, 16, 19, 1],
  ],
  [[3, 20, 6]],
)
yard(
  'The Orchard',
  'Trade positions through the clearing at the center.',
  [
    [1, 2],
    [22, 10],
  ],
  [
    [5, 1, 2, 2],
    [16, 1, 2, 2],
    [8, 4, 2, 2, 14],
    [19, 4, 2, 2, 3],
  ],
  [[11, -2]],
  [[12, 2, 2, 2, 10]],
  [[1, 4, 3, 2, 20]],
  [
    [9, 9, 9, 2, 14],
    [8, 8, 21, 2, 2],
    [16, 16, 15, 4, 8],
    [5, 6, 11, 1, 12],
    [7, 7, 17, 5, 6],
  ],
)
yard(
  'Lawn Invasion',
  'Hold the hedge gaps against the full garden patrol.',
  [
    [2, 3],
    [2, 9],
  ],
  [
    [5, 2, 1, 3],
    [10, 3, 3, 1],
    [16, 1, 1, 3],
    [20, 4, -1, 2],
  ],
  [
    [8, 1, 3],
    [14, -1, 3],
  ],
  [[11, null, 2, 3]],
  [
    [6, 4, 2, 2],
    [18, 1, 2, 2],
  ],
  [
    [8, 8, 8, 1],
    [7, 7, 9, 4],
    [2, 2, 11, 1],
    [9, 9, 15, 4],
    [16, 16, 18, 3],
    [6, 1, 22, 1],
    [4, 5, 22, 5],
    [3, 4, 13, 2],
    [1, 1, 17, 1],
  ],
  [
    [9, 19, 6],
    [1, 22, 6],
  ],
)
yard(
  'Hammer and Anvil',
  'Ironbark can only shield one side. Keep it turning.',
  [
    [2, 6],
    [21, 6],
  ],
  [
    [5, 3, 3, 1, 16],
    [16, 3, 3, 1, 5],
    [11, 2, -2, 1],
  ],
  [],
  [[9, 4, 1, 2, 14]],
  [
    [5, 5, 3, 1, 16],
    [14, 1, 3, 2, 7],
  ],
  [],
  [[13, 12, 6]],
)
