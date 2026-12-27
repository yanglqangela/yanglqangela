import { parsePull } from './pr-catalog.js'
import { openStatus } from './pr-status.js'

const api = 'https://api.github.com'
export function githubRequest(token, request = fetch) {
  return async (url, options = {}) => {
    if (new URL(url).origin !== api) throw Error('Unexpected API host')
    const init = { signal: AbortSignal.timeout(15000), ...options, redirect: 'error' }
    const result = await request(url, {
      ...init,
      headers: { ...init.headers, Authorization: 'Bearer ' + token },
    })
    // Some upstreams make public workflow runs visible only without an installation token.
    if ([403, 404].includes(result.status) && !init.method) return request(url, init)
    return result
  }
}

const query = `query ProfilePR($owner:String!, $repo:String!, $number:Int!) {
  repository(owner:$owner, name:$repo) {
    visibility
    pullRequest(number:$number) {
      url state isDraft mergedAt headRefOid mergeable reviewDecision
      author { login ... on User { databaseId } }
      milestone { title }
      baseRef { branchProtectionRule { requiredStatusCheckContexts } }
      reviewThreads(last:100) { nodes { isResolved isOutdated } }
      commits(last:1) { nodes { commit {
        oid
        statusCheckRollup { contexts(first:100) {
          pageInfo { hasNextPage }
          nodes {
            ... on CheckRun { name status conclusion }
            ... on StatusContext { context state }
          }
        } }
      } } }
    }
  }
}`

async function json(response) {
  if (!response.ok) throw Error('GitHub HTTP ' + response.status)
  return response.json()
}

async function pull(request, url, key) {
  const { owner, repo, number } = parsePull(url)
  const result = await json(
    await request(api + '/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { owner, repo, number } }),
    }),
  )
  const repository = result.data?.repository
  const pr = repository?.pullRequest
  if (!pr) {
    // Public REST metadata can still identify the current commit if GraphQL is restricted.
    const row = await json(await request(key + '/pulls/' + number))
    if (
      row.base?.repo?.private !== false ||
      row.user?.login !== 'yanglqangela' ||
      row.user.id !== 162299059 ||
      row.html_url !== url
    )
      throw Error('Unverified REST response')
    return {
      state: row.merged_at ? 'MERGED' : row.state.toUpperCase(),
      mergedAt: row.merged_at,
      isDraft: row.draft,
      headRefOid: row.head.sha,
      milestone: row.milestone,
      mergeable: row.mergeable === false ? 'CONFLICTING' : row.mergeable ? 'MERGEABLE' : 'UNKNOWN',
    }
  }
  if (
    repository.visibility !== 'PUBLIC' ||
    pr.author?.login !== 'yanglqangela' ||
    pr.author.databaseId !== 162299059 ||
    pr.url !== url
  )
    throw Error('Unverified GraphQL response')
  return pr
}

async function workflows(request, key, sha) {
  const result = await json(await request(key + '/actions/runs?head_sha=' + sha + '&per_page=100'))
  if (!Array.isArray(result.workflow_runs) || result.total_count > result.workflow_runs.length)
    throw Error('Incomplete workflow list')
  // A re-run or a new PR event supersedes earlier runs of the same workflow on this head.
  const latest = new Map()
  for (const run of result.workflow_runs) {
    if (run.head_sha !== sha || !['pull_request', 'pull_request_target', 'merge_group'].includes(run.event))
      continue
    const id = run.workflow_id ?? run.name
    if (!latest.has(id) || run.id > latest.get(id).id) latest.set(id, run)
  }
  return [...latest.values()]
}

function checksFor(pr) {
  const commit = pr.commits?.nodes?.[0]?.commit
  if (!commit || commit.oid !== pr.headRefOid) return
  if (commit.statusCheckRollup === null) return []
  const contexts = commit.statusCheckRollup?.contexts
  if (!contexts?.nodes || contexts.pageInfo.hasNextPage) return
  return contexts.nodes.map((c) => ({
    name: c.name ?? c.context,
    state: c.conclusion ?? c.status ?? c.state,
  }))
}

async function refresh(request, url, prior, stats) {
  const { owner, repo, own } = parsePull(url)
  const key = api + '/repos/' + owner + '/' + repo
  const pr = await pull(request, url, key)
  const title = prior.title ? { title: prior.title } : {}
  if (pr.state === 'CLOSED') return null
  if (pr.state === 'MERGED') {
    return {
      state: 'merged',
      ...title,
      ...(own ? { mergedAt: new Date(pr.mergedAt).toISOString().slice(0, 10) } : {}),
    }
  }
  if (pr.state !== 'OPEN' || typeof pr.isDraft !== 'boolean' || !/^[a-f0-9]{40}$/.test(pr.headRefOid))
    throw Error('Invalid PR state')
  const checks = checksFor(pr)
  const jobs = await workflows(request, key, pr.headRefOid).catch(() => null)
  const required = pr.baseRef?.branchProtectionRule?.requiredStatusCheckContexts
  const status = openStatus({
    ...pr,
    workflows: jobs ?? [],
    checks: checks ?? [],
    threads: pr.reviewThreads?.nodes,
    requiredChecksMissing: required?.filter((name) => !checks?.some((c) => c.name === name)),
  })
  // Keep only inaccessible fields from the last snapshot. An empty successful response clears old flags.
  const keep = (...fields) => {
    for (const field of fields) if (prior[field] !== undefined) status[field] ??= prior[field]
  }
  if (!jobs) keep('waiting', 'startupFailure', 'assistantFailure', 'ci')
  if (!checks) keep('cla', 'ci')
  if (!required && !status.ci && prior.ci === 'missing') status.ci = 'missing'
  if (!pr.reviewThreads?.nodes) keep('discussion')
  if (pr.reviewDecision === undefined) keep('review')
  if (pr.mergeable === 'UNKNOWN') keep('conflict')
  if (jobs) stats.workflows++
  if (checks) stats.checks++
  if (pr.reviewThreads?.nodes) stats.reviews++
  return { ...status, ...title }
}

export async function refreshDetails(latest, request, report = console.warn) {
  const next = structuredClone(latest)
  const stats = { active: 0, verified: 0, workflows: 0, checks: 0, reviews: 0 }
  for (const group of [next.requests, next.personal || {}]) {
    for (const [url, prior] of Object.entries(group)) {
      if (prior.state === 'merged') continue
      stats.active++
      try {
        const updated = await refresh(request, url, prior, stats)
        if (updated) group[url] = updated
        else delete group[url]
        stats.verified++
      } catch (error) {
        report('Could not refresh ' + url + ' (' + error.message + ')')
      }
    }
  }
  return { next, stats }
}
