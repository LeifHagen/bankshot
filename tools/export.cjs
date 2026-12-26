const fs = require('node:fs')
const { join, resolve } = require('node:path')
const { execFileSync } = require('node:child_process')
const dir = resolve('dist')
const html = 'Bankshot-Campaign.html'
function archive(name, cwd, files) {
  const zip = join(dir, `Bankshot-${name}.zip`)
  execFileSync('zip', ['-q', '-9', '-r', '-FS', zip, ...files], { cwd })
  execFileSync('unzip', ['-t', zip])
}
archive('Campaign', dir, [html])
const files = ['host.cjs', 'Start Wi-Fi.command', 'README.txt']
for (const file of files)
  fs.cpSync(
    join(file === 'host.cjs' ? 'dist/server' : 'server', file),
    join(dir, 'lan', file),
  )
fs.cpSync('node_modules/ws', join(dir, 'lan/node_modules/ws'), {
  recursive: true,
})
archive('WiFi', dir, [
  html,
  ...files.map((f) => `lan/${f}`),
  'lan/node_modules/ws',
])
archive('Online-Service', '.', [
  'Dockerfile',
  '.dockerignore',
  'package.json',
  'package-lock.json',
  'server/online.ts',
  'server/assets.ts',
  'server/host.ts',
  'ONLINE.txt',
  'src',
  'assets',
  'tools/build.cjs',
  'tools/boundaries.cjs',
])
