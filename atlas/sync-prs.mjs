import { readFile, writeFile } from 'node:fs/promises'
import { catalog, visibleProjects } from './pr-catalog.js'
import { projectSnapshot } from './pr-status.js'
import { publicStates } from './pr-live.js'

const [monitor, stars] = process.argv.slice(2)
const load = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
const target = new URL('./progress.json', import.meta.url)
const previous = await load(target)
// Discover all public PRs before adding check and review details from the monitor.
const latest = await publicStates(previous)
const next = monitor
  ? projectSnapshot(
      catalog,
      (await load(monitor)).prs,
      latest,
      stars ? await load(stars) : latest.stars,
      new Date().toISOString().slice(0, 10),
    )
  : latest
// A live merge or closure can arrive between the monitor run and publication.
if (monitor) {
  for (const url of Object.keys(next.requests)) {
    const live = latest.requests[url]
    if (!live) delete next.requests[url]
    else if (live.state !== next.requests[url].state) next.requests[url] = live
  }
  for (const [url, status] of Object.entries(latest.requests)) next.requests[url] ??= status
  next.asOf =
    JSON.stringify(next.requests) === JSON.stringify(previous.requests)
      ? previous.asOf
      : new Date().toISOString().slice(0, 10)
}
// New upstreams may appear between catalog edits. A missing star count should
// never prevent a verified PR state from being published.
const visible = visibleProjects(next.requests)
const repos = visible.map((p) => p.repo.slice('https://github.com/'.length))
const today = new Date().toISOString().slice(0, 10)
if (!stars && (next.starsAsOf !== today || repos.some((repo) => next.stars[repo] === undefined))) {
  try {
    const counts = {}
    for (let i = 0; i < repos.length; i += 8) {
      const params = new URLSearchParams({
        q: repos
          .slice(i, i + 8)
          .map((repo) => 'repo:' + repo)
          .join(' '),
        per_page: '100',
      })
      const result = await fetch('https://api.github.com/search/repositories?' + params, {
        signal: AbortSignal.timeout(8000),
      })
      if (!result.ok) throw Error('Star counts unavailable')
      for (const item of (await result.json()).items) {
        if (repos.includes(item.full_name) && !item.private && Number.isSafeInteger(item.stargazers_count))
          counts[item.full_name] = item.stargazers_count
      }
    }
    if (
      repos.every((repo) => counts[repo] !== undefined) &&
      repos.some((repo) => next.stars[repo] !== counts[repo])
    ) {
      next.stars = { ...next.stars, ...counts }
      next.starsAsOf = today
    }
  } catch {
    console.warn('Keeping the previous public star counts.')
  }
}
if (JSON.stringify(previous) !== JSON.stringify(next)) {
  await writeFile(target, JSON.stringify(next, null, 2) + '\n')
}
await import('./profile.mjs')
console.log(Object.keys(next.requests).length, 'upstream PRs across', visible.length, 'repositories')
