function checkGraph({ inputs, outputs }, browser) {
  const checked = new Set()
  const stack = []
  function visit(path) {
    if (checked.has(path) || path.startsWith('node_modules/')) return
    if (stack.includes(path))
      throw Error(`Import cycle: ${[...stack, path].join(' -> ')}`)
    stack.push(path)
    for (const dependency of inputs[path].imports) {
      if (!dependency.external) visit(dependency.path)
    }
    stack.pop()
    checked.add(path)
  }
  for (const path of Object.keys(inputs)) visit(path)
  if (!browser) return
  for (const output of Object.values(outputs)) {
    for (const dependency of output.imports) {
      if (dependency.external)
        throw Error(`External browser import: ${dependency.path}`)
    }
  }
}

function checkTemplate(page) {
  if (!page.includes('<!-- game -->')) throw Error('Missing game entry')
  for (const match of page.matchAll(
    /(?:\b(?:src|href)\s*=\s*|url\(\s*)["']?([^"'\s)>]+)/gi,
  )) {
    if (!match[1].startsWith('data:') && !match[1].startsWith('#')) {
      throw Error(`Unexpected page dependency: ${match[1]}`)
    }
  }
}

module.exports = { checkGraph, checkTemplate }
