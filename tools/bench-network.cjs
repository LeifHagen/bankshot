const { buildSync } = require('esbuild')
const { performance } = require('node:perf_hooks')
const { runInThisContext } = require('node:vm')
const { outputFiles } = buildSync({
  stdin: {
    contents: `
      export * from './src/multiplayer/protocol.ts'
      export {arena} from './src/simulation/arena.ts'
      export {simulationHz,simulationStep} from './src/simulation/rules.ts'
      export {protocolVersion} from './src/multiplayer/constants.ts'
      export {tick} from './src/simulation/tick.ts'
      export {duoMaps} from './src/campaign/index.ts'
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: 'iife',
  globalName: 'bench',
  minify: true,
  footer: { js: 'bench;' },
})
const {
  simulationHz,
  simulationStep,
  protocolVersion,
  arena,
  tick,
  duoMaps,
  packFrame,
  readMessage,
  parseGameplay,
} = runInThisContext(outputFiles[0].text)
const frames = []
const steps = simulationHz * 3
let simulationMs = 0
const quiet = () => {}
const command = { dx: 0, dy: 0, x: 700, y: 300, fire: true, mine: false }
for (let index = 0; index < duoMaps.length; index++) {
  const world = arena(index, 1, true)
  const owned = (items) =>
    items.map((item) => ({ ...item, owner: world.tanks.indexOf(item.owner) }))
  for (let step = 1; step <= steps; step++) {
    const start = performance.now()
    tick(world, command, simulationStep, quiet, command)
    simulationMs += performance.now() - start
    if (step % 12) continue
    const { time, tanks, walls, zones } = world
    frames.push(
      JSON.stringify(
        packFrame({
          v: protocolVersion,
          type: 'frame',
          round: 1,
          seq: step,
          index,
          state: 'playing',
          time,
          tanks,
          walls,
          zones,
          mines: owned(world.mines),
          shots: owned(world.shots),
          events: [],
        }),
      ),
    )
  }
}
console.log(
  `Simulation: ${Math.round((1000 * steps * duoMaps.length) / simulationMs)} ticks/s across ${duoMaps.length} co-op arenas`,
)
function decode(text) {
  if (!parseGameplay(readMessage(text), true))
    throw Error('Rejected a host snapshot')
}
frames.forEach(decode)
const samples = frames
  .map((text) => {
    const start = performance.now()
    decode(text)
    return performance.now() - start
  })
  .sort((a, b) => a - b)
console.log(
  `${samples.length} compact snapshots, ${duoMaps.length} arenas. JSON decode + validation: median ${samples[Math.floor(samples.length * 0.5)].toFixed(3)} ms, p95 ${samples[Math.floor(samples.length * 0.95)].toFixed(3)} ms.`,
)
