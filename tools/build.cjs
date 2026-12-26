const fs = require('node:fs')
const { join, basename } = require('node:path')
const { gzipSync } = require('node:zlib')
const { buildSync } = require('esbuild')
const { checkGraph, checkTemplate } = require('./boundaries.cjs')
const server = buildSync({
  metafile: true,
  entryPoints: ['server/online.ts', 'server/host.ts', 'server/assets.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  external: ['ws'],
  outdir: 'dist/server',
  outExtension: { '.js': '.cjs' },
})
checkGraph(server.metafile, false)
if (process.argv.includes('--server-only')) process.exit(0)
const out = 'dist/site'
const logo = fs.readFileSync('assets/branding/hot-shot.svg', 'base64')
const page = fs
  .readFileSync('src/index.html', 'utf8')
  .replaceAll(
    'assets/branding/hot-shot.svg',
    `data:image/svg+xml;base64,${logo}`,
  )
checkTemplate(page)
const bundle = (offline) => {
  const build = buildSync({
    metafile: true,
    entryPoints: ['src/client/play.ts'],
    bundle: true,
    write: false,
    minify: true,
    target: 'es2022',
    format: 'iife',
    loader: { '.wav': offline ? 'dataurl' : 'file' },
    outdir: out,
    publicPath: '/assets/v1',
    assetNames: '[name]-[hash]',
    entryNames: 'game-[hash]',
  })
  checkGraph(build.metafile, true)
  return build.outputFiles
}
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })
const files = bundle(false)
const script = files.find((file) => file.path.endsWith('.js'))
const html = page.replace(
  '<!-- game -->',
  `<script src="/assets/v1/${basename(script.path)}"></script>`,
)
fs.writeFileSync(join(out, 'index.html'), html)
for (const file of files) fs.writeFileSync(file.path, file.contents)
const code = gzipSync(html).length + gzipSync(script.contents).length
const tracks = files.filter((f) => f.path.endsWith('.wav'))
const audio = tracks.reduce((n, f) => n + f.contents.length, 0)
console.log(
  `Hosted HTML + JS (gzip): ${code} bytes; ${tracks.length} on-demand tracks: ${audio} bytes`,
)
if (code > 75000 || tracks.length !== 4)
  throw Error('Hosted code or track budget exceeded')
if (!process.argv.includes('--site-only')) {
  const [game] = bundle(true)
  if (/<\/script/i.test(game.text)) throw Error('Unsafe inline script')
  const offline = page.replace(
    '<!-- game -->',
    () => `<script>${game.text}</script>`,
  )
  const size = Buffer.byteLength(offline)
  console.log(`Offline HTML: ${size} bytes`)
  if (
    size > 11565857 ||
    offline.includes('/assets/v1/') ||
    offline.split('data:audio/').length !== 5
  )
    throw Error('Offline asset or size regression')
  fs.writeFileSync('dist/Bankshot-Campaign.html', offline)
}
