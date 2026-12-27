import { contributions } from './data.js'
import { sprite } from './pixels.js'
import progress from './progress.json' with { type: 'json' }

export const snapshot = progress.starsAsOf
export const asOf = progress.asOf
const count = (p) => progress.stars[p.repo.slice('https://github.com/'.length)]
export const stars = (p) => count(p).toLocaleString('en-US')
export const ranked = [...contributions].sort((a, b) => count(b) - count(a))
export const statusOf = (r) => progress.requests[r.url]
export const countLabel = (n) => n + (n === 1 ? ' PR' : ' PRs')
const labels = {
  all: '全部|All',
  open: '开放|Open',
  draft: '草稿|Draft',
  merged: '已合并|Merged',
  closed: '已关闭|Closed',
  waiting: 'CI 待批准|Awaiting CI approval',
}
export const matches = (r, filter) => {
  const { state, waiting } = statusOf(r)
  return filter === 'all' || (filter === 'waiting' ? !!waiting : state === filter)
}
const requests = contributions.flatMap((p) => p.requests)
export const totals = Object.fromEntries(
  Object.keys(labels).map((k) => [k, requests.filter((r) => matches(r, k)).length]),
)
export const filters = Object.keys(totals).filter((k) => totals[k] > 0)
export function filtersHTML(t, active) {
  return filters
    .map(
      (k) =>
        `<button type="button" data-filter="${k}" aria-pressed="${k === active}">${t(labels[k])} <b>${totals[k]}</b></button>`,
    )
    .join('')
}
export function overview() {
  const link = 'https://yanglqangela.github.io/yanglqangela/#mode=open&focus=oss-ragflow&list=1'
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
}
const reviews = {
  APPROVED: '已批准|Approved',
  CHANGES_REQUESTED: '需修改|Changes requested',
  REVIEW_REQUIRED: '待评审|Review required',
}
function details(p, t, short) {
  const parts = []
  if (p.conflict) parts.push(t('代码冲突|Merge conflict'))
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
    const list = p.requests.filter((r) => matches(r, filter))
    const n = list.length
    if (!n) continue
    const opened = readme
      ? ['oss-v2rayN', 'oss-echarts'].includes(p.id)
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
    let summary = t('多种状态|Mixed status')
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
