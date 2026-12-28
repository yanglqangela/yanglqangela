import {
  projects,
  tech,
  groups,
  byId,
  projectsUsing,
  related,
  contributions,
  portfolio,
  owner,
} from './data.js'
import { tr, modes, tags, initial, normalize, search, graphFor } from './model.js'
import { icon } from './icons.js'
import { loadUpdates } from './live.js'
import { discover, registerProjects } from './discovery.js'
import { makeView } from './view.js'
import {
  asOf,
  cardStatus,
  table,
  pixel,
  stars,
  snapshot,
  countLabel,
  ranked,
  filters,
  filtersHTML,
  refreshContributions,
  totals,
} from './ledger.js'
const $ = (id) => document.getElementById(id)
const t = (s) => tr(s, locale)
let state,
  locale,
  has3D = false,
  expanded = false,
  spinning = false
const view = makeView(select, (flag) => {
  has3D = flag
  controls()
})
const modeNames = { map: '项目全景|Projects', stack: '技术栈|Tech stack', open: '开源贡献|Open source' }
const modeIcons = { map: 'dosh', stack: 'skills', open: 'chest' }
const arrow = icon('arrow', 16)
const ledger = document.createElement('dialog')
ledger.id = 'ledger'
ledger.setAttribute('aria-labelledby', 'ledgerTitle')
document.body.append(ledger)
ledger.onclick = (e) => {
  if (e.target === ledger) ledger.close()
  const button = e.target.closest('button[data-filter]')
  if (!button) return
  const filter = button.dataset.filter
  for (const b of ledger.querySelectorAll('button[data-filter]')) b.setAttribute('aria-pressed', b === button)
  ledger.querySelector('.pr-table').innerHTML = table(t, pixel, state.focus, filter)
  ledger.scrollTop = 0
  const params = new URLSearchParams(location.hash.slice(1))
  params.set('list', '1')
  params.set('status', filter)
  history.replaceState(null, '', '#' + params.toString())
}
function showLedger() {
  const fromHash = new URLSearchParams(location.hash.slice(1)).get('status')
  const filter = filters.includes(fromHash) ? fromHash : 'all'
  ledger.innerHTML = `<section><div class="ledgerTitle"><h2 id="ledgerTitle">${pixel('chest', 30)} ${t(modeNames.open)}</h2>
    <button data-action="dismiss" aria-label="${t('关闭|Close')}">${icon('close')}</button></div>
    <div class="pr-filters" role="group" aria-label="${t('按状态筛选|Filter by status')}">${filtersHTML(t, filter)}</div>
    <div class="pr-table">${table(t, pixel, state.focus, filter)}</div>
    <p>${t('状态更新|Status updated')} ${asOf} · ${t('星标统计日期|Stars on')} ${snapshot} · ${t('点击 PR 编号查看最新状态|Select a PR number for its current status')}</p></section>`
  ledger.showModal()
  ledger.scrollTop = 0
}
const touchLayout = matchMedia('(pointer: coarse), (max-width: 760px)')
touchLayout.addEventListener('change', controls)
function ext(href, label, cls = '') {
  return `<a class="${cls}" href="${href}" target="_blank" rel="noopener noreferrer">${label} ${arrow}</a>`
}
function read() {
  const params = new URLSearchParams(location.hash.slice(1))
  if (!params.get('focus') && tags.includes(params.get('group'))) {
    const first = projects.find((p) => p.group === params.get('group'))
    if (first) params.set('focus', first.id)
  }
  const lang = params.get('lang') || navigator.language
  locale = lang.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  state = normalize(Object.fromEntries(params))
  render()
  if (state.mode === 'open' && params.get('list') === '1') {
    showLedger()
  } else if (ledger.open) ledger.close()
}
ledger.onclose = () => {
  const params = new URLSearchParams(location.hash.slice(1))
  if (params.get('list') === '1') {
    params.delete('list')
    params.delete('status')
    history.replaceState(null, '', '#' + params.toString())
  }
}
function go(next, lang = locale) {
  const was = location.hash
  location.hash = new URLSearchParams({ ...normalize(next), lang }).toString()
  if (was === location.hash) read()
}
function select(id) {
  if (id === 'hub') {
    go(initial)
    return
  }
  if (!byId.has(id)) return
  const same = id === state.focus
  if (same && state.mode === 'map') {
    go({ ...state, mode: 'stack' })
    return
  }
  if (same && state.mode === 'open') {
    if (expanded) expandMap(false)
    document.querySelector('.requests a')?.focus()
    return
  }
  go({ ...state, focus: id })
  if (matchMedia('(max-width: 760px)').matches) $('inspector').scrollTop = 0
}
function setMode(mode) {
  if (state.mode === mode && state.group === 'all') return
  const n = byId.get(state.focus)
  let focus = n.id
  if (mode === 'map' && n.kind !== 'project')
    focus =
      n.kind === 'tech'
        ? (projectsUsing(n.id)[0]?.id ?? initial.focus)
        : n.id === 'oss-echarts'
          ? 'asset'
          : initial.focus
  if (mode === 'stack' && n.kind === 'oss') focus = n.id === 'oss-echarts' ? 'echarts' : initial.focus
  if (mode === 'open')
    focus =
      (n.id === 'echarts' || n.id === 'asset') && byId.has('oss-echarts')
        ? 'oss-echarts'
        : (contributions[0]?.id ?? initial.focus)
  go({ mode, focus })
}
function groupButton(g) {
  const active = state.group === g
  const label = g === 'all' ? t('全部|All') : t(groups[g].name)
  const short = { ai: 'AI', work: '企业|Work', life: '教育生活|Life', discovered: '新作|New' }
  const text = short[g] ? `<span>${label}</span><span class="short">${t(short[g])}</span>` : label
  return `<button data-group="${g}" aria-label="${label}" aria-pressed="${active}" style="--ink:${groups[g]?.color || '#f2f6ff'}">${g === 'all' ? '' : '<i></i>'}${text}</button>`
}
function controls() {
  const hints = has3D
    ? touchLayout.matches
      ? '滑动旋转 · 点选节点|Drag to orbit · Tap a node'
      : '拖动旋转 · 滚轮缩放 · 点选节点|Drag to orbit · Scroll to zoom · Select a node'
    : '点选节点查看详情|Select a node for details'
  $('help').innerHTML = `<span>${has3D ? '3D' : '2D'}</span>${t(hints)}`
  const acts = [
    ['plus', '放大|Zoom in'],
    ['minus', '缩小|Zoom out'],
    ['reset', '复位|Reset view'],
  ]
  if (has3D) acts.push(spinning ? ['pause', '暂停旋转|Pause rotation'] : ['play', '自动旋转|Auto-rotate'])
  acts.push(expanded ? ['shrink', '显示详情 (Esc)|Show details (Esc)'] : ['expand', '展开星图|Expand map'])
  $('tools').innerHTML = acts
    .map(
      ([id, s]) =>
        `<button data-action="${id}" title="${t(s)}" aria-label="${t(s)}">${icon(id, 17)}${id === 'shrink' ? t('详情|Details') : ''}</button>`,
    )
    .join('')
}
function expandMap(on) {
  expanded = on
  document.body.classList.toggle('expanded', on)
  controls()
  document.querySelector(on ? '[data-action=shrink]' : '[data-action=expand]').focus({ preventScroll: true })
}
function sourceLinks(n) {
  const links = n.repo && !n.privateSource ? [ext(n.repo, t('项目仓库|Repository'), 'primary')] : []
  for (const l of n.sources || []) links.push(ext(l.url, t(l.name), links.length ? '' : 'primary'))
  return links.length ? `<div class="links">${links.join('')}</div>` : ''
}
function privacy(n) {
  return n.privateSource
    ? `<span class="privateMark" title="${t('技术栈已通过源码核对|Stack verified against the source')}">${icon('lock', 13)}${t('私有|Private')}</span>`
    : ''
}
function selector(n, sub = '') {
  if (!n) return ''
  const badge = n.kind !== 'tech' ? pixel(n.id, 24) : icon(n.icon || 'code', 17)
  return `<button class="row" data-node="${n.id}" style="--tone:${groups[n.group].color}"><span class="badge">${badge}</span><span><b>${t(n.title)}${privacy(n)}</b><small>${t(sub || n.category || groups[n.group].name)}</small></span>${icon('right', 14)}</button>`
}
const liveProjects = new Map()

// Only text nodes receive content from remote files. Link destinations and
// technology IDs come from the local catalog.
function showSources(project, panel) {
  const details = panel.querySelector('.liveSources')
  const update = liveProjects.get(project.id)
  if (!details || !update) return
  const summary = update[locale]
  if (summary) panel.querySelector('.desc').textContent = summary
  const count = update.sources.filter((s) => s.ok).length
  const title =
    count === 0
      ? t('使用内置资料|Using built-in data')
      : count === update.sources.length
        ? t('已读取公开资料|Public sources loaded')
        : t('部分资料使用内置版本|Some sources unavailable')
  details.dataset.status = count === 0 ? 'fallback' : count === update.sources.length ? 'loaded' : 'partial'
  details.querySelector('summary').textContent = title + ' · ' + count + '/' + update.sources.length
  const list = details.querySelector('div')
  list.replaceChildren()
  if (locale === 'zh' && update.role) {
    const role = document.createElement('p')
    role.textContent = update.role
    list.append(role)
  }
  for (const source of update.sources) {
    const a = document.createElement('a')
    a.href = source.url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.textContent = (source.ok ? '✓ ' : t('未读取 · |Unavailable · ')) + source.label + ' ↗'
    list.append(a)
  }
}
function projectChips(n) {
  return n.tech.map((id) => `<button data-node="${id}">${t(byId.get(id).title)}</button>`).join('')
}
async function refreshProjects() {
  const curated = projects.filter((p) => !p.evidence)
  const result = await loadUpdates(curated)
  const changed = new Set()
  for (const p of curated) {
    const info = result.get(p.id)
    liveProjects.set(p.id, info)
    if (info.tech.join() === p.tech.join()) continue
    changed.add(p.id)
    for (const id of [...info.tech, ...p.tech])
      if (p.tech.includes(id) !== info.tech.includes(id)) changed.add(id)
    p.tech = info.tech
  }
  const n = byId.get(state.focus)
  if (n.kind === 'project') {
    const panel = $('inspector')
    showSources(n, panel)
    if (changed.has(n.id)) panel.querySelector('.chips').innerHTML = projectChips(n)
  }
  if (!changed.size) return
  if (n.kind === 'tech' && changed.has(n.id)) renderPanel(n)
  if ($('finder').open) matches()
  if (state.mode === 'map') {
    renderHeading(n)
    if (state.group !== 'all' || [...changed].some((id) => byId.get(id).kind === 'tech' && byId.get(id).pos))
      updateMap()
  } else if (state.mode === 'stack' && changed.has(n.id)) updateMap()
}

let discovery
const repoStatus = document.createElement('div')
repoStatus.id = 'repoStatus'
$('finder').append(repoStatus)
async function refreshRepositories(curatedReady) {
  let storage
  try {
    storage = window.localStorage
  } catch {
    /* Disabled in some privacy modes. */
  }
  discovery = await discover(fetch, storage)
  if (discovery.dosh) {
    await curatedReady
    const project = byId.get('dosh')
    project.privateSource = false
    project.repo = discovery.dosh.url
    project.stage = '关联公开仓库|Public repository'
    project.tech = [...new Set([...project.tech, ...discovery.dosh.tools])]
  }
  const added = registerProjects(discovery.matches)
  if (added.length || discovery.dosh) {
    const params = new URLSearchParams(location.hash.slice(1))
    const focus = params.get('focus')
    if (
      (focus && focus !== state.focus && byId.has(focus)) ||
      (!focus && added.some((p) => p.group === params.get('group')))
    )
      read()
    else if (state.mode !== 'open') {
      const n = byId.get(state.focus)
      renderHeading(n)
      renderLegend()
      if (n.kind === 'tech' || (n.id === 'dosh' && discovery.dosh)) renderPanel(n)
      else $('inspector').querySelector('.sectionBar code').textContent = itemCount(n)
      updateMap()
    }
  }
  if ($('finder').open) matches()
}
function siblings(n) {
  if (n.kind === 'project')
    return state.group === 'all' ? projects : projects.filter((p) => p.group === state.group)
  return n.kind === 'tech' ? tech : contributions
}
function itemCount(n) {
  const list = siblings(n)
  return String(list.indexOf(n) + 1).padStart(2, '0') + ' / ' + list.length
}
function renderPanel(n) {
  const project = n.kind === 'project'
  const counter = itemCount(n)
  const unit = t(
    project ? '项目档案|Project' : n.kind === 'tech' ? '技术节点|Technology' : '贡献记录|Contribution',
  )
  const header = `<div class="sectionBar"><span>${unit}</span><div><button data-step="-1" aria-label="${t('上一项|Previous')}">${icon('left', 16)}</button><code>${counter}</code><button data-step="1" aria-label="${t('下一项|Next')}">${icon('right', 16)}</button></div></div>`
  const title = `<div class="panelTitle"><span class="emblem">${n.kind !== 'tech' ? pixel(n.id, 34) : icon(n.icon || 'code', 26)}</span><div><small>${t(n.category || groups[n.group].name)}${n.stage ? ' · ' + t(n.stage) : ''}${privacy(n)}</small><h2>${t(n.title)}</h2></div></div>`
  let contents = ''
  if (project) {
    const rel = related(n.id)
    if (n.evidence) {
      for (const other of projects.filter((p) => !p.evidence)) {
        const shared = n.tech.filter((id) => other.tech.includes(id))
        if (shared.length)
          rel.push({ project: other, shared, label: shared.map((id) => t(byId.get(id).title)).join(' · ') })
      }
      rel.sort((a, b) => b.shared.length - a.shared.length)
      rel.splice(3)
    }
    const toStack = state.mode === 'map'
    const intro = n.evidence
      ? `<p class="desc"></p>
      ${n.evidence.length ? '<h3>' + t('收录依据|Repository evidence') + '</h3><p>' + n.evidence.map(t).join(' · ') + '</p>' : ''}`
      : `<p class="desc">${t(n.problem)}</p>
      <div class="flow">${n.flow.map((x) => '<span>' + t(x) + '</span>').join(icon('right', 13))}</div>
      <h3>${t('实现方式|How it works')}</h3><p>${t(n.decision)}</p>`
    contents = `${intro}
      <h3 class="withAction">${t('技术栈|Technologies')}<button data-mode="${toStack ? 'stack' : 'map'}">${t(toStack ? '展开关系|Explore stack' : '返回全景|View map')} ${icon('right', 13)}</button></h3>
      <div class="chips">${projectChips(n)}</div>
      ${n.evidence || n.id === 'dohx' ? '' : `<details class="liveSources"><summary>${t('正在读取公开资料…|Loading public sources…')}</summary><div></div></details>`}
      ${sourceLinks(n)}
      ${n.id === 'asset' ? selector(byId.get('oss-echarts'), '查看 ECharts 贡献|See ECharts contribution') : ''}
      ${rel.length ? '<h3>' + t(n.evidence ? '相同技术的项目|Shared technologies' : '相关项目|Shared work') + '</h3>' + rel.map((x) => selector(x.project, x.label)).join('') : ''}`
  } else if (n.kind === 'tech') {
    const used = projectsUsing(n.id)
    contents = `<p class="desc">${t(n.problem)}</p>
      <div class="links">${ext(n.url, t('技术来源|Technology source'), 'primary')}</div>
      <h3>${t('使用这个技术的项目|Used in')} · ${used.length}</h3>
      ${used.map((p) => selector(p)).join('')}
      ${n.id === 'echarts' ? selector(byId.get('oss-echarts'), '查看 ECharts 贡献|See contribution') : ''}`
  } else {
    const count = n.requests.length
    contents = `<button class="tally" data-action="ledger" title="${t('星标统计日期|Stars on')} ${snapshot}">${pixel('star', 16)} ${stars(n)} <span>·</span> ${countLabel(count)} ${pixel(n.id, 10 + count * 15, count)} <strong>${t('全部贡献|View all')} ${icon('right', 14)}</strong></button>
      <div class="requests">${n.requests.map((r) => ext(r.url, `<span><code>#${r.number}</code>${t(r.label)}${cardStatus(r, t)}</span>`)).join('')}</div>
      ${sourceLinks(n)}
      ${n.id === 'oss-echarts' ? '<h3>' + t('实际使用|Used in') + '</h3>' + selector(byId.get('asset')) : ''}
      <h3>${t('其他贡献|Other contributions')}</h3>
      ${ranked
        .filter((p) => p !== n)
        .map((p) => selector(p, stars(p) + ' ' + t('星标|stars') + ' · ' + countLabel(p.requests.length)))
        .join('')}`
  }
  const pane = $('inspector')
  pane.style.setProperty('--tone', groups[n.group].color)
  pane.innerHTML =
    header +
    title +
    contents +
    `<footer>${ext(portfolio, t('作品集|Portfolio'))}${ext(owner + 'yanglqangela/tree/main/atlas', t('图谱源码|Map source'))}${ext('https://github.com/vasturiano/3d-force-graph', '3d-force-graph')}</footer>`
  if (n.evidence) pane.querySelector('.desc').textContent = n.summary || t(n.problem)
  else if (project) showSources(n, pane)
  pane.scrollTop = 0
}
function updateMap() {
  view.update(graphFor(state, view.small()), locale)
}
function renderHeading(n) {
  const stack = state.mode === 'stack'
  const oss = state.mode === 'open'
  const count =
    state.group === 'all' ? projects.length : projects.filter((p) => p.group === state.group).length
  const subtitle = oss
    ? `${contributions.length} ${t('个上游仓库|repositories')}  ·  ${totals.all} ${t('个拉取请求|pull requests')}`
    : stack
      ? t(
          n.kind === 'tech'
            ? '连接使用这项技术的项目|Projects that use this technology'
            : '连接项目采用的技术和外部工具|Tools and technologies used here',
        )
      : `${count} ${t('个项目|projects')}  ·  ${new Set(projects.filter((p) => state.group === 'all' || p.group === state.group).flatMap((p) => p.tech)).size} ${t('项技术与工具|technologies & tools')}`
  const heading = oss ? t('开源贡献|Open source') : stack ? t(n.title) : t('项目星图|Project atlas')
  document.title = heading + ' · yanglqangela'
  $('heading').innerHTML = `<h1>${heading}</h1><p>${subtitle}</p>`
}
function renderLegend() {
  const visible = tags.filter((group) => projects.some((p) => p.group === group))
  $('legend').classList.toggle('extended', visible.length > 3)
  $('legend').innerHTML =
    state.mode === 'map'
      ? ['all', ...visible].map(groupButton).join('') +
        `<button data-mode="stack" class="legendTool" style="--ink:${groups.tech.color}"><i></i>${t('技术|Tools')}</button>`
      : (state.mode === 'open'
          ? `<button data-action="ledger">${pixel('chest', 18)}${t('贡献列表|PR list')}</button>`
          : '') + `<button data-action="home">${icon('left', 16)}${t('返回全景|All projects')}</button>`
}
function render() {
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
  const n = byId.get(state.focus)
  renderHeading(n)
  $('modes').innerHTML = modes
    .filter((m) => m !== 'open' || contributions.length)
    .map(
      (m) =>
        `<button data-mode="${m}" aria-pressed="${state.mode === m}">${pixel(modeIcons[m], 19)}${t(modeNames[m])}</button>`,
    )
    .join('')
  $('search').innerHTML =
    icon('search', 16) + `<span>${t('搜索项目或技术|Find a project or tool')}</span><kbd>/</kbd>`
  $('search').setAttribute('aria-label', t('搜索项目或技术|Search projects or tools'))
  $('lang').textContent = locale === 'zh' ? 'EN' : '中文'
  renderLegend()
  $('query').placeholder = t(
    '输入项目名、技术、业务或 PR 编号|Project, technology, business area or PR number',
  )
  $('finder').setAttribute('aria-label', t('搜索图谱|Search the atlas'))
  $('query').setAttribute('aria-label', $('query').placeholder)
  $('close').innerHTML = icon('close')
  $('close').setAttribute('aria-label', t('关闭|Close'))
  document.querySelector('.find-box span').innerHTML = icon('search')
  spinning = false
  view.rotate(false)
  renderPanel(n)
  controls()
  updateMap()
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  const { node, step, mode, group, action } = b.dataset
  if (node) {
    if ($('finder').open) $('finder').close()
    select(node)
  } else if (mode) setMode(mode)
  else if (group) {
    const focus = projects.find((p) => p.group === group || group === 'all').id
    go({ focus, group, mode: 'map' })
  } else if (step) {
    const current = byId.get(state.focus)
    const list = siblings(current)
    const next = list[(list.indexOf(current) + Number(step) + list.length) % list.length]
    select(next.id)
  } else if (action === 'expand' || action === 'shrink') expandMap(!expanded)
  else if (action === 'ledger') showLedger()
  else if (action === 'dismiss') ledger.close()
  else if (action === 'home') go(initial)
  else if (action === 'reset') {
    spinning = false
    view.rotate(false)
    view.reset()
    controls()
  } else if (action === 'play' || action === 'pause') {
    spinning = !spinning
    view.rotate(spinning)
    controls()
  } else if (action) view.zoom(action === 'plus' ? 1.23 : 1 / 1.23)
  else if (b.id === 'lang') go(state, locale === 'zh' ? 'en' : 'zh')
  else if (b.id === 'search') find()
  else if (b.id === 'close') $('finder').close()
})
function matches() {
  const list = search($('query').value)
  $('repoStatus').textContent = !discovery
    ? t('正在检查公开仓库…|Checking public repositories…')
    : !discovery.available
      ? t('暂时无法读取仓库，已显示内置项目|Repository list unavailable. Showing built-in projects.')
      : t('自动收录|Discovered') +
        ' · ' +
        projects.filter((p) => p.group === 'discovered').length +
        '   /   ' +
        t('实验室|Lab') +
        ' · ' +
        projects.filter((p) => p.group === 'lab').length +
        (discovery.partial ? t('（部分待核实）| (partial)') : '')
  $('results').innerHTML =
    list
      .map((n) => selector(n, n.kind === 'oss' ? n.requests.map((p) => '#' + p.number).join(' · ') : ''))
      .join('') || '<p>' + t('没有匹配结果，试试 FastAPI 或 DocQA。|No match. Try FastAPI or DocQA.') + '</p>'
}
function find() {
  $('query').value = ''
  matches()
  $('finder').showModal()
  $('results').scrollTop = 0
  $('query').focus()
}
$('query').oninput = matches
$('finder').onclick = (e) => {
  if (e.target === $('finder')) $('finder').close()
}
document.addEventListener('keydown', (e) => {
  if (ledger.open || e.ctrlKey || e.metaKey || e.altKey) return
  if (!$('finder').open) {
    if (e.key === 'Escape' && expanded) expandMap(false)
    if (e.key === '/') {
      e.preventDefault()
      find()
    }
    return
  }
  const rows = Array.from($('results').querySelectorAll('button'))
  if (e.key === 'Enter' && e.target === $('query')) {
    e.preventDefault()
    rows[0]?.click()
  }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const next = rows.indexOf(e.target) + (e.key === 'ArrowUp' ? -1 : 1)
    ;(rows[next] || $('query')).focus()
  }
})
window.addEventListener('hashchange', read)
read()
view.start()
// Label widths can change after the first paint or on a slow font load.
document.fonts.ready.then(updateMap)
refreshRepositories(refreshProjects())
async function refreshPRs() {
  try {
    if (!(await refreshContributions())) return
  } catch {
    return // Keep the last verified snapshot offline or when rate limited.
  }
  state = normalize(state)
  render()
  if ($('finder').open) matches()
  if (ledger.open) {
    if (state.mode !== 'open') ledger.close()
    else showLedger()
  }
}
refreshPRs()
let resizeTimer
new ResizeObserver(() => {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    updateMap()
  }, 90)
}).observe($('space'))
