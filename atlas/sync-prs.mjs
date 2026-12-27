import { readFile, writeFile } from 'node:fs/promises'
import { contributions } from './data.js'
import { projectSnapshot } from './pr-status.js'

const [monitor, stars] = process.argv.slice(2)
if (!monitor) throw Error('Usage: npm run sync -- <pr-status.json> [public-star-counts.json]')
const load = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
const target = new URL('./progress.json', import.meta.url)
const previous = await load(target)
const { prs } = await load(monitor)
const next = projectSnapshot(
  contributions,
  prs,
  previous,
  stars ? await load(stars) : previous.stars,
  new Date().toISOString().slice(0, 10),
)
if (JSON.stringify(previous) !== JSON.stringify(next)) {
  await writeFile(target, JSON.stringify(next, null, 2) + '\n')
}
await import('./profile.mjs')
console.log(Object.keys(next.requests).length, 'upstream PRs across', contributions.length, 'repositories')
