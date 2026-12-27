import { catalog } from './pr-catalog.js'

// Only use GitHub to update the state of a known, public PR. Descriptions,
// links and identities are local. A missing search hit never implies closure.
export async function publicStates(previous, request = fetch, now = new Date(), source = catalog) {
  const params = new URLSearchParams({
    q: 'is:pr is:public author:yanglqangela -user:yanglqangela',
    sort: 'updated',
    per_page: '100',
  })
  const response = await request('https://api.github.com/search/issues?' + params, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(6500),
    headers: { Accept: 'application/vnd.github+json' },
  })
  if (!response.ok) throw Error('GitHub PR search unavailable')
  const result = await response.json()
  if (result.incomplete_results || !Array.isArray(result.items)) throw Error('Incomplete PR search')
  const items = new Map(result.items.map((item) => [item?.html_url, item]))
  const requests = {}
  let verified = 0
  for (const project of source)
    for (const { url, number } of project.requests) {
      const row = items.get(url),
        prior = previous.requests[url]
      if (prior && prior.state !== 'closed') requests[url] = prior
      if (
        !row?.pull_request ||
        row.pull_request.html_url !== url ||
        row.number !== number ||
        row.user?.login !== 'yanglqangela' ||
        row.user.id !== 162299059 ||
        !['open', 'closed'].includes(row.state)
      )
        continue
      if (row.state === 'closed') {
        if (row.pull_request.merged_at === null) delete requests[url]
        else if (Number.isFinite(Date.parse(row.pull_request.merged_at))) requests[url] = { state: 'merged' }
        else continue
      } else {
        if (typeof row.draft !== 'boolean') continue
        const state = row.draft ? 'draft' : 'open'
        requests[url] = prior?.state === state ? prior : { state }
      }
      verified++
    }
  if (!verified) throw Error('No verified PR states')
  if (JSON.stringify(requests) === JSON.stringify(previous.requests)) return previous
  return { ...previous, requests, asOf: now.toISOString().slice(0, 10) }
}
