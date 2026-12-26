const { buildSync } = require("esbuild");
const { performance } = require("node:perf_hooks");
const { runInThisContext } = require("node:vm");
const { outputFiles } = buildSync({
  stdin: {
    contents: `export * from './src/multiplayer/protocol';export {arena} from './src/simulation/arena';export {tick} from './src/simulation/tick';export {duoMaps} from './src/campaign/index';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  format: "iife",
  globalName: "bench",
  minify: true,
  footer: { js: "bench;" },
});
const { arena, tick, duoMaps, packFrame, readMessage, parseGameplay } =
  runInThisContext(outputFiles[0].text);
const frames = [];
const command = { dx: 0, dy: 0, x: 700, y: 300, fire: true, mine: false };
for (let index = 0; index < duoMaps.length; index++) {
  const g = arena(index, 1, true);
  const owned = (items) =>
    items.map((item) => ({ ...item, owner: g.tanks.indexOf(item.owner) }));
  for (let step = 1; step <= 360; step++) {
    tick(g, command, 1 / 120, () => {}, command);
    if (step % 12) continue;
    const { time, tanks, walls, zones } = g;
    frames.push(
      JSON.stringify(
        packFrame({
          v: 1,
          type: "frame",
          round: 1,
          seq: step,
          index,
          state: "playing",
          time,
          tanks,
          walls,
          zones,
          mines: owned(g.mines),
          shots: owned(g.shots),
          events: [],
        }),
      ),
    );
  }
}
function decode(text) {
  if (!parseGameplay(readMessage(text), true))
    throw Error("Rejected a host snapshot");
}
frames.forEach(decode);
const samples = frames
  .map((text) => {
    const start = performance.now();
    decode(text);
    return performance.now() - start;
  })
  .sort((a, b) => a - b);
console.log(
  `${samples.length} compact snapshots, ${duoMaps.length} arenas. JSON decode + validation: median ${samples[Math.floor(samples.length * 0.5)].toFixed(3)} ms, p95 ${samples[Math.floor(samples.length * 0.95)].toFixed(3)} ms.`,
);
