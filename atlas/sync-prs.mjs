import { readFile, writeFile } from 'node:fs/promises'
import { catalog, visibleProjects } from './pr-catalog.js'
import { projectSnapshot } from './pr-status.js'
import { publicStates } from './pr-live.js'

const [monitor, stars] = process.argv.slice(2)
const load = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
const target = new URL('./progress.json', import.meta.url)
const previous = await load(target)
const next = monitor
  ? projectSnapshot(
      catalog,
      (await load(monitor)).prs,
      previous,
      stars ? await load(stars) : previous.stars,
      new Date().toISOString().slice(0, 10),
    )
  : await publicStates(previous)
if (JSON.stringify(previous) !== JSON.stringify(next)) {
  await writeFile(target, JSON.stringify(next, null, 2) + '\n')
}
await import('./profile.mjs')
console.log(
  Object.keys(next.requests).length,
  'upstream PRs across',
  visibleProjects(next.requests).length,
  'repositories',
)
