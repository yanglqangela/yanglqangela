import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { sprite } from './pixels.js'
import { asOf, details, overview, snapshot, table } from './ledger.js'
import { tr } from './model.js'
import { contributions, projects } from './data.js'
import { parsePull, safeTitle } from './pr-catalog.js'
import progress from './progress.json' with { type: 'json' }

// The two PR tables have independent boundaries. Never add cards to the selection.
const root = fileURLToPath(new URL('../', import.meta.url))
const dir = join(root, 'assets', 'oss')
const file = join(root, 'README.md')
const md = await readFile(file, 'utf8')
const start = md.indexOf('<!-- upstream-projects -->')
const end = md.indexOf('<!-- /upstream-projects -->')
if (start < 0 || end <= start) throw Error('Missing contribution boundaries')
const files = new Map()
function image(id, width, count = 0) {
  if (!/^[\w.-]+$/.test(id)) throw Error('Invalid sprite identifier')
  const name = (count ? 'gems-' : '') + id + '.svg'
  files.set(name, sprite(id, count) + '\n')
  return '<img src="./assets/oss/' + name + '" alt="" width="' + width + '" align="absmiddle">'
}
image('lock', 16)
for (const { id } of projects) image(id, 23)
function personalPRs() {
  const descriptions = {
    'agent#1': 'Prepared the FastAPI agent service for local testing.',
    'first#3':
      'Added a semantic search example using Sentence Transformers and FAISS to retrieve the three closest matches.',
  }
  const personal = Object.entries(progress.personal || {})
    .filter(([url, pr]) => parsePull(url)?.own && ['open', 'draft', 'merged'].includes(pr.state))
    .sort(([, a], [, b]) => (b.mergedAt || '').localeCompare(a.mergedAt || ''))
  if (!personal.length) return ''
  const rows = personal.map(([url, pr]) => {
    const { repo, number } = parsePull(url)
    const icon = image('repo-' + repo, 23)
    const title = descriptions[repo + '#' + number] || safeTitle(pr.title) || 'PR #' + number
    const status =
      pr.state === 'merged'
        ? 'Merged · ' + pr.mergedAt
        : [pr.state === 'draft' ? 'Draft' : 'Open', details(pr, (s) => tr(s, 'en'), false)]
            .filter(Boolean)
            .join(' · ')
    return '| ' + icon + ' [' + repo + ' #' + number + '](' + url + ') | ' + title + ' | ' + status + ' |'
  })
  return [
    '<details>',
    '<summary><strong>Pull requests in my own projects</strong></summary>',
    '',
    '| Pull request | What changed | Status |',
    '| --- | --- | --- |',
    ...rows,
    '',
    '</details>',
  ].join('\n')
}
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
let next = md.slice(0, start) + header + '\n\n' + section + '\n\n' + md.slice(end)
if (progress.personal) {
  const a = '<!-- personal-pull-requests -->',
    b = '<!-- /personal-pull-requests -->'
  const first = next.indexOf(a),
    last = next.indexOf(b)
  if (first < 0 || last <= first) throw Error('Missing personal PR boundaries')
  next = next.slice(0, first + a.length) + '\n\n' + personalPRs() + '\n\n' + next.slice(last)
}
if (process.argv.includes('--check')) {
  if (next !== md) throw Error('Profile table is out of date')
  for (const [name, body] of files)
    if ((await readFile(join(dir, name), 'utf8')) !== body) throw Error(name + ' is out of date')
} else {
  await mkdir(dir, { recursive: true })
  for (const [name, body] of files) await writeFile(join(dir, name), body)
  await writeFile(file, next)
}
