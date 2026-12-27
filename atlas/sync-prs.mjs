import { appendFile, readFile, writeFile } from 'node:fs/promises'
import { githubRequest, refreshDetails } from './github.mjs'
import { catalog, visibleProjects } from './pr-catalog.js'
import { projectSnapshot } from './pr-status.js'
import { publicStates } from './pr-live.js'

const cloud = process.argv[2] === '--github'
if (cloud && !process.env.GITHUB_TOKEN) throw Error('Missing GitHub Actions token')
const request = cloud ? githubRequest(process.env.GITHUB_TOKEN) : fetch
const [monitor, stars] = cloud ? [] : process.argv.slice(2)
const today = new Date().toISOString().slice(0, 10)
const load = async (file) => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
const target = new URL('./progress.json', import.meta.url)
const previous = await load(target)
const latest = await publicStates(previous, request)
let next = monitor
  ? projectSnapshot(
      catalog,
      (await load(monitor)).prs,
      latest,
      stars ? await load(stars) : latest.stars,
      today,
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
}
if (cloud) {
  const result = await refreshDetails(latest, request)
  next = result.next
  const { active, verified, workflows, checks, reviews } = result.stats
  const coverage = [
    verified + '/' + active + ' active PRs',
    workflows + ' workflow lists',
    checks + ' check lists',
    reviews + ' reviews',
  ].join(' · ')
  console.log(coverage)
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'coverage=' + coverage + '\n')
  if ([verified, workflows, checks, reviews].some((n) => n < active))
    console.warn('::warning::Some check or review details were unavailable. ' + coverage)
}
next.asOf = ['requests', 'personal'].some(
  (key) => JSON.stringify(next[key]) !== JSON.stringify(previous[key]),
)
  ? today
  : previous.asOf
// New upstreams may appear between catalog edits. A missing star count should
// never prevent a verified PR state from being published.
const visible = visibleProjects(next.requests)
const repos = visible.map((p) => p.repo.slice('https://github.com/'.length))
if (
  !stars &&
  (next.starsAsOf !== today ||
    (cloud && process.env.GITHUB_EVENT_NAME !== 'schedule') ||
    repos.some((repo) => next.stars[repo] === undefined))
) {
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
      const result = await request('https://api.github.com/search/repositories?' + params, {
        signal: AbortSignal.timeout(8000),
      })
      if (!result.ok) throw Error('Star counts unavailable')
      const page = await result.json()
      if (page.incomplete_results) throw Error('Incomplete repository search')
      for (const item of page.items) {
        if (repos.includes(item.full_name) && !item.private && Number.isSafeInteger(item.stargazers_count))
          counts[item.full_name] = item.stargazers_count
      }
    }
    if (repos.some((repo) => counts[repo] === undefined)) throw Error('Missing star counts')
    if (repos.some((repo) => next.stars[repo] !== counts[repo])) {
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
