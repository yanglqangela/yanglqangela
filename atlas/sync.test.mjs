import test from 'node:test'
import assert from 'node:assert/strict'
import { githubRequest, refreshDetails } from './github.mjs'
import { updatedStates } from './ledger.js'

const url = 'https://github.com/example/widget/pull/2'
const sha = '2'.repeat(40)
const snapshot = {
  asOf: '2026-12-20',
  starsAsOf: '2026-12-20',
  stars: { 'example/widget': 1 },
  requests: { [url]: { state: 'open', waiting: 3, review: 'REVIEW_REQUIRED', title: 'Widget' } },
}
const ok = (value) => ({ ok: true, json: async () => value })
const unavailable = { ok: false, status: 403 }
const pr = {
  url,
  author: { login: 'yanglqangela', databaseId: 162299059 },
  headRefOid: sha,
  state: 'OPEN',
  isDraft: false,
  mergeable: 'MERGEABLE',
  reviewDecision: null,
  reviewThreads: { nodes: [] },
  baseRef: { branchProtectionRule: null },
  milestone: null,
  commits: { nodes: [{ commit: { oid: sha, statusCheckRollup: null } }] },
}
const graph = (fields = {}, visibility = 'PUBLIC') =>
  ok({ data: { repository: { visibility, pullRequest: { ...pr, ...fields } } } })
const run = (id, workflow_id, conclusion, head_sha = sha) => ({
  id,
  workflow_id,
  conclusion,
  head_sha,
  event: 'pull_request',
})
const runs = (...jobs) => ok({ workflow_runs: jobs, total_count: jobs.length })
const sync = (data, workflows = runs(), initial = snapshot) =>
  refreshDetails(
    initial,
    async (path) => (path.endsWith('/graphql') ? data : workflows),
    () => {},
  )

test('installation token is confined to the GitHub API, with a public fallback for restricted runs', async () => {
  const calls = []
  const request = githubRequest('test-token', async (path, options) => {
    calls.push(options)
    return calls.length === 1 ? unavailable : ok([])
  })
  await assert.rejects(request('https://api.github.com.example.com/'))
  await request('https://api.github.com/repos/example/widget/actions/runs')
  assert.equal(calls.length, 2)
  assert.equal(calls[0].headers.Authorization, 'Bearer test-token')
  assert.equal(calls[0].redirect, 'error')
  assert.equal(calls[1].headers?.Authorization, undefined)
})

test('active PRs use only current runs and project public review and check flags', async () => {
  const contexts = {
    pageInfo: { hasNextPage: false },
    nodes: [
      { context: 'license/cla', state: 'SUCCESS' },
      { name: 'test', status: 'COMPLETED', conclusion: 'FAILURE' },
    ],
  }
  const result = await sync(
    graph({
      mergeable: 'CONFLICTING',
      reviewDecision: 'CHANGES_REQUESTED',
      milestone: { title: '1.0.0' },
      reviewThreads: { nodes: [{ isResolved: false, isOutdated: false, body: 'private note' }] },
      commits: { nodes: [{ commit: { oid: sha, statusCheckRollup: { contexts } } }] },
    }),
    runs(
      run(1, 1, 'action_required'),
      run(4, 1, 'success'),
      run(5, 2, 'action_required'),
      run(6, 3, 'action_required', 'old'),
    ),
  )
  assert.deepEqual(result.stats, { active: 1, verified: 1, workflows: 1, checks: 1, reviews: 1 })
  assert.deepEqual(result.next.requests[url], {
    state: 'open',
    title: 'Widget',
    waiting: 1,
    review: 'CHANGES_REQUESTED',
    ci: 'failed',
    conflict: true,
    discussion: true,
    cla: true,
    milestone: '1.0.0',
  })
  assert.equal(snapshot.requests[url].waiting, 3)
  const cleared = await sync(graph(), runs(), result.next)
  assert.deepEqual(cleared.next.requests[url], { state: 'open', title: 'Widget' })
  const unchanged = await sync(graph(), runs(), cleared.next)
  assert.equal(JSON.stringify(unchanged.next), JSON.stringify(cleared.next))
})

test('live closure and merge supersede delayed search, including personal PRs', async () => {
  assert.deepEqual((await sync(graph({ state: 'CLOSED' }))).next.requests, {})
  const merged = await sync(graph({ state: 'MERGED' }))
  assert.deepEqual(merged.next.requests[url], { state: 'merged', title: 'Widget' })
  assert.equal((await sync(unavailable, unavailable, merged.next)).stats.active, 0)
  const mine = 'https://github.com/yanglqangela/widget/pull/2'
  const personal = await sync(
    graph({ url: mine, state: 'MERGED', mergedAt: '2026-12-25T01:00:00Z' }),
    runs(),
    { requests: {}, personal: { [mine]: snapshot.requests[url] } },
  )
  assert.deepEqual(personal.next.personal[mine], { state: 'merged', title: 'Widget', mergedAt: '2026-12-25' })
  assert.deepEqual(personal.next.requests, {})
})

test('incomplete or unverified data cannot overwrite last known states', async () => {
  for (const data of [
    graph({}, 'PRIVATE'),
    graph({ author: { login: 'other' } }),
    graph({ url: 'invalid' }),
    unavailable,
  ])
    assert.deepEqual((await sync(data)).next, snapshot)
  const partial = await sync(graph({ reviewDecision: 'APPROVED' }), unavailable)
  assert.equal(partial.next.requests[url].waiting, 3)
  assert.equal(partial.next.requests[url].review, 'APPROVED')
  assert.equal(partial.stats.workflows, 0)
  const missing = await sync(
    graph({ baseRef: { branchProtectionRule: { requiredStatusCheckContexts: ['CI'] } } }),
  )
  assert.equal(missing.next.requests[url].ci, 'missing')
})

test('Pages reads the published snapshot without credentials even when public search is limited', async () => {
  const data = {
    ...snapshot,
    asOf: '2026-12-26',
    stars: { 'example/widget': 3 },
    requests: {
      [url]: {
        state: 'open',
        ci: 'passed',
        waiting: 2,
        milestone: '<script>',
        review: 'constructor',
        title: 'Hi | <img>',
      },
    },
  }
  const next = await updatedStates(snapshot, async (path, options) => {
    assert.equal(options.credentials, 'omit')
    return path.includes('raw.githubusercontent.com') ? ok(data) : unavailable
  })
  assert.deepEqual(next.requests[url], { state: 'open', ci: 'passed', waiting: 2, title: 'Hi img' })
  assert.equal(next.stars['example/widget'], 3)
  for (const bad of [
    { ...data, asOf: '2020-01-01' },
    { ...data, requests: { 'bad url': { state: 'open' } } },
    null,
  ])
    assert.deepEqual(await updatedStates(snapshot, async () => ok(bad)), snapshot)
  assert.equal(
    await updatedStates(snapshot, async () => {
      throw Error('offline')
    }),
    snapshot,
  )
})

test('live discovery can close a PR after the latest published refresh', async () => {
  const row = {
    html_url: url,
    number: 2,
    state: 'closed',
    user: { login: 'yanglqangela', id: 162299059 },
    pull_request: { html_url: url, merged_at: null },
  }
  const result = await updatedStates(snapshot, async (path) =>
    path.includes('raw.githubusercontent.com') ? ok(snapshot) : ok({ items: [row], total_count: 1 }),
  )
  assert.deepEqual(result.requests, {})
})
