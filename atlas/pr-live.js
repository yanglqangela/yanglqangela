import { catalog, parsePull, safeTitle } from './pr-catalog.js'

// One public search covers personal and upstream contributions. Never infer a
// closure from a missing page, a missing item or an incomplete search.
async function searchPages(request) {
  const params = new URLSearchParams({
    q: 'is:pr is:public author:yanglqangela',
    sort: 'updated',
    per_page: '100',
  })
  const items = new Map()
  for (let page = 1; page <= 10; page++) {
    params.set('page', String(page))
    const response = await request('https://api.github.com/search/issues?' + params, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!response.ok) throw Error('GitHub PR search unavailable')
    const result = await response.json()
    if (result.incomplete_results || !Array.isArray(result.items)) throw Error('Incomplete PR search')
    for (const item of result.items)
      if (item?.html_url && !items.has(item.html_url)) items.set(item.html_url, item)
    if (result.items.length < 100 || items.size >= result.total_count) break
  }
  return items
}

function verifiedState(row, number) {
  if (
    row.user?.login !== 'yanglqangela' ||
    row.user.id !== 162299059 ||
    row.pull_request?.html_url !== row.html_url ||
    row.number !== number ||
    row.repository_visibility === 'private' ||
    row.repository?.private ||
    row.private
  )
    return
  if (row.state === 'open' && typeof row.draft === 'boolean') return row.draft ? 'draft' : 'open'
  if (row.state !== 'closed') return
  if (row.pull_request.merged_at === null) return 'closed'
  if (Number.isFinite(Date.parse(row.pull_request.merged_at))) return 'merged'
}

export async function publicStates(previous, request = fetch, now = new Date(), source = catalog) {
  const items = await searchPages(request)
  const curated = new Set(source.flatMap((p) => p.requests.map((r) => r.url)))
  const requests = { ...previous.requests }
  const personal = { ...previous.personal }
  let verified = 0
  for (const [url, row] of items) {
    const link = parsePull(url)
    if (!link) continue
    const state = verifiedState(row, link.number)
    if (!state) continue
    verified++
    const target = link.own ? personal : requests
    const prior = target[url]
    // Once merged a PR cannot be reopened. A lagging search must not undo it.
    if (prior?.state === 'merged' && state !== 'merged') continue
    if (state === 'closed') {
      delete target[url]
      continue
    }
    const status = prior?.state === state ? { ...prior } : { state }
    if (!curated.has(url)) status.title = safeTitle(row.title) || prior?.title || 'PR #' + link.number
    if (link.own && state === 'merged')
      status.mergedAt = new Date(row.pull_request.merged_at).toISOString().slice(0, 10)
    target[url] = status
  }
  if (!verified) throw Error('No verified PR states')
  const changed = JSON.stringify(previous.requests) !== JSON.stringify(requests)
  if (!changed && JSON.stringify(previous.personal || {}) === JSON.stringify(personal)) return previous
  const next = { ...previous, requests, asOf: changed ? now.toISOString().slice(0, 10) : previous.asOf }
  if (previous.personal || Object.keys(personal).length) next.personal = personal
  return next
}
