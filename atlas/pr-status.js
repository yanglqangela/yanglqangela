import { parsePull, safeTitle } from './pr-catalog.js'
// Publish only the fields needed to draw a status. Never copy the monitor record.
export function projectStatus(url, pr) {
  if (
    !pr ||
    pr.url !== url ||
    pr.author !== 'yanglqangela' ||
    pr.isPublic !== true ||
    !pr.headRepository?.startsWith('yanglqangela/') ||
    !['OPEN', 'CLOSED', 'MERGED'].includes(pr.state) ||
    (pr.state === 'OPEN' && typeof pr.isDraft !== 'boolean')
  ) {
    throw Error('Unverified PR ' + url)
  }
  if (pr.mergedAt || pr.state === 'MERGED') return { state: 'merged' }
  if (pr.state === 'CLOSED') return { state: 'closed' }
  return openStatus(pr)
}

// All callers verify the public repository and the PR author before projecting.
export function openStatus(pr) {
  const state = pr.isDraft ? 'draft' : 'open'
  const out = { state }
  const jobs = pr.workflows
  const checks = pr.checks
  const waiting = new Set(
    jobs
      .filter((w) => w.conclusion === 'action_required' || (!w.conclusion && w.awaitingApproval))
      .map((w) => w.html_url || w),
  ).size
  if (waiting) out.waiting = waiting
  const results = new Set([
    ...checks.map((c) => c.state.toLowerCase()),
    ...jobs.map((w) => w.conclusion || w.status),
  ])
  const has = (...names) => names.some((n) => results.has(n))
  // A successful workflow may skip individual jobs, such as issue triage on a PR.
  const workflowsPassed = jobs.length > 0 && jobs.every((w) => w.conclusion === 'success')
  if (has('failure', 'failed', 'error', 'timed_out', 'stale')) out.ci = 'failed'
  else if (has('in_progress', 'queued', 'waiting', 'pending', 'requested')) out.ci = 'running'
  else if (has('cancelled', 'canceled')) out.ci = 'cancelled'
  else if (
    jobs
      .filter((w) => w.name === 'CI')
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0]?.conclusion === 'success'
  )
    out.ci = 'ciPassed'
  else if (has('skipped') && !workflowsPassed) out.ci = 'skipped'
  else if (pr.requiredChecksMissing?.length) out.ci = 'missing'
  else if (workflowsPassed) out.ci = 'passed'
  if (has('startup_failure')) out.startupFailure = true
  if (jobs.some((w) => w.name === 'PR Assistant' && w.conclusion === 'startup_failure'))
    out.assistantFailure = true
  if (checks.some((c) => c.name === 'license/cla' && c.state === 'SUCCESS')) out.cla = true
  if (pr.mergeable === 'CONFLICTING') out.conflict = true
  if (pr.threads?.some((thread) => !thread.isResolved && !thread.isOutdated)) out.discussion = true
  if (
    checks.some((c) => c.name === 'cherry-review' && c.state === 'SUCCESS') &&
    pr.reviews?.some((r) => r.author === 'cherry-pr-review' && r.state === 'APPROVED')
  )
    out.botApproved = true
  if (['CHANGES_REQUESTED', 'APPROVED', 'REVIEW_REQUIRED'].includes(pr.reviewDecision))
    out.review = pr.reviewDecision
  if (/^\d+\.\d+(?:\.\d+)?$/.test(pr.milestone?.title)) out.milestone = pr.milestone.title
  return out
}

export function projectSnapshot(projects, records, previous, counts, today) {
  const stars = {},
    requests = {}
  for (const project of projects) {
    const name = project.repo.slice('https://github.com/'.length)
    const n = counts[name]
    if (!Number.isSafeInteger(n) || n < 0) throw Error('Missing star count for ' + name)
    stars[name] = n
    for (const { url } of project.requests) {
      const status = projectStatus(url, records[url])
      if (status.state !== 'closed') requests[url] = status
    }
  }
  const curated = new Set(projects.flatMap((p) => p.requests.map((r) => r.url)))
  for (const [url, prev] of Object.entries(previous.requests || {})) {
    if (curated.has(url)) continue
    const parsed = parsePull(url)
    if (!parsed || parsed.own) continue
    const info = records[url]
    const status = info && info.headRepository?.startsWith('yanglqangela/') ? projectStatus(url, info) : prev
    if (status.state === 'closed') continue
    requests[url] = { ...status, title: safeTitle(prev.title) || 'PR #' + parsed.number }
    const key = parsed.owner + '/' + parsed.repo
    if (Number.isSafeInteger(counts[key])) stars[key] = counts[key]
  }
  // Each date refers to the last change in that dataset, not the last poll.
  const changed = (key, data) => JSON.stringify(previous[key]) !== JSON.stringify(data)
  return {
    asOf: changed('requests', requests) ? today : previous.asOf,
    starsAsOf: changed('stars', stars) ? today : previous.starsAsOf,
    stars,
    requests,
    ...(previous.personal ? { personal: previous.personal } : {}),
  }
}
