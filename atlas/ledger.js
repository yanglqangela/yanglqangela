import { contributions, replaceContributions } from './data.js'
import { publicStates } from './pr-live.js'
import { parsePull, safeTitle } from './pr-catalog.js'
import { sprite } from './pixels.js'
import progress from './progress.json' with { type: 'json' }

export let snapshot = progress.starsAsOf
export let asOf = progress.asOf
let current = progress
const count = (p) => current.stars[p.repo.slice('https://github.com/'.length)] ?? -1
export const stars = (p) => (count(p) < 0 ? '—' : count(p).toLocaleString('en-US'))
export let ranked, totals, filters
export const statusOf = (r) => current.requests[r.url]
export const countLabel = (n) => n + (n === 1 ? ' PR' : ' PRs')
const labels = {
  all: '全部|All',
  merged: '已合并|Merged',
  open: '开放|Open',
  draft: '草稿|Draft',
  waiting: 'CI 待批准|Awaiting CI approval',
}
export const matches = (r, filter) => {
  const { state, waiting } = statusOf(r)
  return filter === 'all' || (filter === 'waiting' ? !!waiting : state === filter)
}
const hasMerge = (p) => p.requests.some((r) => matches(r, 'merged'))
function updateTotals() {
  ranked = [...contributions].sort((a, b) => Number(hasMerge(b)) - Number(hasMerge(a)) || count(b) - count(a))
  const requests = contributions.flatMap((p) => p.requests)
  totals = Object.fromEntries(
    Object.keys(labels).map((k) => [k, requests.filter((r) => matches(r, k)).length]),
  )
  filters = Object.keys(totals).filter((k) => totals[k] > 0)
}
updateTotals()
export async function refreshContributions(request = fetch) {
  const next = await updatedStates(current, request)
  if (JSON.stringify(next) === JSON.stringify(current)) return false
  current = next
  asOf = next.asOf
  snapshot = next.starsAsOf
  replaceContributions(next.requests)
  updateTotals()
  return true
}
export function filtersHTML(t, active) {
  return filters
    .map(
      (k) =>
        `<button type="button" data-filter="${k}" aria-pressed="${k === active}">${t(labels[k])} <b>${totals[k]}</b></button>`,
    )
    .join('')
}
export function overview() {
  if (!contributions.length) return ''
  const link = 'https://yanglqangela.github.io/yanglqangela/#mode=open&focus=' + ranked[0].id + '&list=1'
  const parts = [`**${contributions.length} projects**`, `[${countLabel(totals.all)}](${link})`]
  for (const k of filters) {
    if (k === 'all' || k === 'waiting') continue
    const label = k === 'draft' && totals[k] > 1 ? 'drafts' : k
    parts.push(`[${totals[k]} ${label}](${link}&status=${k})`)
  }
  return parts.join(' &nbsp;·&nbsp; ')
}
export function pixel(id, width, count = 0) {
  return `<span class="pixel" aria-hidden="true" style="width:${width}px">${sprite(id, count)}</span>`
}
const checks = {
  running: '检查中|Checks pending',
  failed: '检查失败|Check failed',
  cancelled: '检查已取消|Checks cancelled',
  skipped: 'CI 已跳过|CI skipped',
  missing: '必需检查未上报|Required check missing',
  passed: 'Actions 已通过|Actions passed',
  ciPassed: 'CI 已通过|CI passed',
}
const reviews = {
  APPROVED: '已批准|Approved',
  CHANGES_REQUESTED: '需修改|Changes requested',
  REVIEW_REQUIRED: '待评审|Review required',
}
// Pages is published independently of main. Load only the public fields needed by the map.
function published(data, previous) {
  const date = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
  if (
    !date(data.asOf) ||
    !date(data.starsAsOf) ||
    data.asOf < previous.asOf ||
    data.starsAsOf < previous.starsAsOf ||
    !data.requests ||
    Array.isArray(data.requests) ||
    typeof data.requests !== 'object' ||
    !data.stars ||
    typeof data.stars !== 'object'
  )
    return previous
  const requests = {},
    stars = {}
  for (const [url, p] of Object.entries(data.requests)) {
    const link = parsePull(url)
    if (!link || link.own || !['draft', 'open', 'merged'].includes(p?.state)) return previous
    const row = { state: p.state }
    if (Number.isSafeInteger(p.waiting) && p.waiting > 0) row.waiting = p.waiting
    if (typeof p.ci === 'string' && Object.hasOwn(checks, p.ci)) row.ci = p.ci
    if (typeof p.review === 'string' && Object.hasOwn(reviews, p.review)) row.review = p.review
    if (typeof p.milestone === 'string' && /^\d+\.\d+(?:\.\d+)?$/.test(p.milestone))
      row.milestone = p.milestone
    for (const k of ['discussion', 'conflict', 'cla', 'startupFailure', 'assistantFailure', 'botApproved'])
      if (p[k] === true) row[k] = true
    if (safeTitle(p.title)) row.title = safeTitle(p.title)
    requests[url] = row
    const name = link.owner + '/' + link.repo
    const count = data.stars[name]
    if (Number.isSafeInteger(count) && count >= 0) stars[name] = count
  }
  if (
    Object.entries(previous.requests).some(
      ([url, pr]) => pr.state === 'merged' && requests[url]?.state !== 'merged',
    )
  )
    return previous
  return { ...previous, asOf: data.asOf, starsAsOf: data.starsAsOf, requests, stars }
}
export async function updatedStates(previous, request) {
  const url = 'https://raw.githubusercontent.com/yanglqangela/yanglqangela/main/atlas/progress.json'
  let base = previous
  try {
    const response = await request(url, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-cache',
      signal: AbortSignal.timeout(5000),
    })
    if (response.ok) base = published(await response.json(), previous)
  } catch {
    // A direct public search can still discover newer PRs when the snapshot is unavailable.
  }
  return publicStates(base, request).catch(() => base)
}
export function details(p, t, short) {
  const parts = []
  if (p.conflict) parts.push(t('代码冲突|Merge conflict'))
  if (p.discussion) parts.push(t('有未解决的讨论|Open discussion'))
  if (p.botApproved && !p.review) parts.push(t('机器人评审通过|Bot review passed'))
  if (p.review && (!short || p.review !== 'REVIEW_REQUIRED')) parts.push(t(reviews[p.review]))
  if (p.waiting)
    parts.push(
      short
        ? t('CI 待批准|CI approval needed')
        : t(
            `${p.waiting} 个工作流待批准|${p.waiting} ${p.waiting === 1 ? 'workflow needs' : 'workflows need'} approval`,
          ),
    )
  if (p.ci) parts.push(t(checks[p.ci]))
  if (p.startupFailure)
    parts.push(
      t(
        p.assistantFailure
          ? '助手启动失败|PR Assistant failed to start'
          : '工作流启动失败|Workflow failed to start',
      ),
    )
  if (p.cla) parts.push(t('CLA 已签|CLA signed'))
  if (p.milestone) parts.push(t('里程碑|Milestone') + ' ' + p.milestone)
  return parts.join(' · ')
}
export function statusLine(r, t, short = false) {
  const p = statusOf(r)
  return [t(labels[p.state]), details(p, t, short)].filter(Boolean).join(' · ')
}
function statusMark(r, t) {
  const p = statusOf(r)
  return `<span class="pr-state ${p.state}">${t(labels[p.state])}</span>`
}
export function cardStatus(r, t) {
  return `<small class="pr-progress">${statusMark(r, t)} ${details(statusOf(r), t, false)}</small>`
}

export function table(t, image = pixel, selected = '', filter = 'all') {
  const readme = !selected
  const link = readme ? '' : ' target="_blank" rel="noopener noreferrer"'
  const rows = []
  for (const p of ranked) {
    const list = p.requests
      .filter((r) => matches(r, filter))
      .sort((a, b) => Number(matches(b, 'merged')) - Number(matches(a, 'merged')))
    const n = list.length
    if (!n) continue
    const opened = readme
      ? hasMerge(p) || ['oss-v2rayN', 'oss-echarts'].includes(p.id)
      : p.id === selected || filter !== 'all'
    const same = list.every((r) => statusLine(r, t, true) === statusLine(list[0], t, true))
    const state = (r) =>
      readme
        ? image('state-' + statusOf(r).state, 15) +
          '&nbsp;<strong>' +
          t(labels[statusOf(r).state]) +
          '</strong>'
        : statusMark(r, t)
    const first = statusOf(list[0])
    let summary = hasMerge(p)
      ? list.filter((r) => matches(r, 'merged')).length + ' ' + t(labels.merged)
      : t('多种状态|Mixed status')
    if (same) {
      const note = details(first, t, true)
      summary = state(list[0]) + (note ? ' · ' + note : '')
    }
    const lines = list.map((r) => {
      const line = `<a href="${r.url}"${link}>#${r.number}</a> ${t(r.label)}`
      const pr = statusOf(r)
      const extra = same
        ? readme
          ? ''
          : details(
              { waiting: pr.waiting, review: pr.review === 'REVIEW_REQUIRED' ? pr.review : null },
              t,
              false,
            )
        : statusLine(r, t)
      return line + (extra ? `<br><sub>${extra}</sub>` : '')
    })
    rows.push(`<tr>
<td><a href="${p.repo}"${link}>${image(p.id, 30)}&nbsp;<strong>${p.title}</strong></a></td>
<td align="right">${image('star', 17)}&nbsp;<strong>${stars(p)}</strong></td>
<td><details${opened ? ' open' : ''}><summary><strong>${countLabel(n)}</strong> ${image(p.id, 10 + 15 * n, n)} &nbsp; ${summary}</summary>
${lines.join('<br>\n')}
</details></td>
</tr>`)
  }
  return `<table>
<thead><tr><th align="left" width="210">${t('项目|Project')}</th><th align="right" width="124">${t('星标|Stars')}</th><th align="left" width="600">${t('拉取请求与进展|Pull requests &amp; status')}</th></tr></thead>
<tbody>
${rows.join('\n')}
</tbody>
</table>`
}
