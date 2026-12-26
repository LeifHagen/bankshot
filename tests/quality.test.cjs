const assert = require('node:assert/strict')
const { readFileSync, readdirSync } = require('node:fs')
const test = require('node:test')
const { runInNewContext } = require('node:vm')
const { bundle } = require('./modules.cjs')
const { checkGraph, checkTemplate } = require('../tools/boundaries.cjs')
const { Unit, units, chapters, Chapter } = runInNewContext(
  bundle(`
  export * from './src/campaign/unit-id.ts'
  export * from './src/campaign/chapters.ts'
  export * from './src/simulation/units.ts'
`),
)

test('saved unit IDs still identify the same roster', () => {
  const names =
    'Player Sentry Skipper Prism Hornet Mortar Flare Hound Ram Bastion Gecko Tempest KingRicochet Ironbark VanishingSun Jack Sprinkler Mirage Cinder Anvil Caldera Crucible'.split(
      ' ',
    )
  names.forEach((name, id) => assert.equal(Unit[name], id))
  const ids = Object.values(Unit)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) {
    const unit = units[id]
    assert.match(unit.color, /^#[a-f0-9]{6}$/i)
    assert(
      unit.name &&
        unit.hp > 0 &&
        unit.speed >= 0 &&
        unit.shellSpeed >= 0 &&
        unit.bounces >= 0,
    )
    if (id !== Unit.Player) assert(unit.trait && unit.counter)
  }
})

test('each chapter has a distinct playable WAV and a stable chapter ID', () => {
  assert.deepEqual(
    { ...Chapter },
    { ToyBox: 0, Yard: 1, WildRuins: 2, EmberRift: 3 },
  )
  assert.equal(chapters.length, Object.keys(Chapter).length)
  const files = chapters.map(({ track }) => `${track}.wav`)
  assert.equal(new Set(files).size, files.length)
  assert.deepEqual(
    [...files].sort(),
    readdirSync('assets/audio')
      .filter((name) => name.endsWith('.wav'))
      .sort(),
  )
  for (const name of files) {
    const bytes = readFileSync(`assets/audio/${name}`)
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF')
    assert.equal(bytes.toString('ascii', 8, 12), 'WAVE')
    assert.equal(bytes.readUInt32LE(4), bytes.length - 8)
  }
})

test('build rejects import cycles, unbundled scripts and external page assets', () => {
  const inputs = {
    a: { imports: [{ path: 'b' }] },
    b: { imports: [{ path: 'a' }] },
  }
  assert.throws(() => checkGraph({ inputs, outputs: {} }, true), /a -> b -> a/)
  const outputs = {
    game: { imports: [{ external: true, path: 'external.js' }] },
  }
  assert.throws(() => checkGraph({ inputs: {}, outputs }, true), /external.js/)
  for (const html of [
    '<script src="https://example.com/app.js"></script>',
    "<style>body{background:url('missing.png')}</style>",
  ]) {
    assert.throws(() => checkTemplate('<!-- game -->' + html), /dependency/)
  }
})
