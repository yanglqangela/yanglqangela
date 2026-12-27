import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { sprite } from './pixels.js'
import { asOf, overview, snapshot, table } from './ledger.js'
import { tr } from './model.js'
import { contributions, projects } from './data.js'

// Only replace the upstream PR table. Keep the project cards, index and personal merges.
const root = fileURLToPath(new URL('../', import.meta.url))
const dir = join(root, 'assets', 'oss')
const file = join(root, 'README.md')
const md = await readFile(file, 'utf8')
const start = md.indexOf('<!-- upstream-projects -->')
const end = md.indexOf('<!-- /upstream-projects -->')
if (start < 0 || end <= start) throw Error('Missing contribution boundaries')
const files = new Map()
function image(id, width, count = 0) {
  const name = (count ? 'gems-' : '') + id + '.svg'
  files.set(name, sprite(id, count) + '\n')
  return '<img src="./assets/oss/' + name + '" alt="" width="' + width + '" align="absmiddle">'
}
image('lock', 16)
for (const { id } of projects) image(id, 23)
for (const id of ['repo-agent', 'repo-first']) image(id, 23)
const section =
  '## ' +
  image('chest', 32) +
  ' Open source\n\n' +
  overview() +
  '\n\n' +
  table((s) => tr(s, 'en'), image) +
  '\n\n<sub>PR status auto-updated ' +
  asOf +
  ' · Stars on ' +
  snapshot +
  ' · [Explore contributions in 3D](https://yanglqangela.github.io/yanglqangela/#mode=open&focus=' +
  (contributions[0]?.id || 'dohx') +
  ')</sub>'
const header = '<!-- upstream-projects -->'
const next = md.slice(0, start) + header + '\n\n' + section + '\n\n' + md.slice(end)
if (process.argv.includes('--check')) {
  if (next !== md) throw Error('Profile table is out of date')
  for (const [name, body] of files)
    if ((await readFile(join(dir, name), 'utf8')) !== body) throw Error(name + ' is out of date')
} else {
  await mkdir(dir, { recursive: true })
  for (const [name, body] of files) await writeFile(join(dir, name), body)
  await writeFile(file, next)
}
