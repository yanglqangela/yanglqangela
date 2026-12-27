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
import { makeView } from './view.js'
const $ = (id) => document.getElementById(id)
const total = contributions.reduce((sum, p) => sum + p.requests.length, 0)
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
const modeIcons = { map: 'map', stack: 'layers', open: 'git' }
const arrow = icon('arrow', 16)
const touchLayout = matchMedia('(pointer: coarse), (max-width: 760px)')
touchLayout.addEventListener('change', controls)
function ext(href, label, cls = '') {
  return `<a class="${cls}" href="${href}" target="_blank" rel="noopener noreferrer">${label} ${arrow}</a>`
}
function read() {
  const params = new URLSearchParams(location.hash.slice(1))
  const lang = params.get('lang') || navigator.language
  locale = lang.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  state = normalize(Object.fromEntries(params))
  render()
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
      n.kind === 'tech' ? (projectsUsing(n.id)[0]?.id ?? 'docqa') : n.id === 'oss-echarts' ? 'asset' : 'docqa'
  if (mode === 'stack' && n.kind === 'oss') focus = n.id === 'oss-echarts' ? 'echarts' : 'docqa'
  if (mode === 'open') focus = n.id === 'echarts' || n.id === 'asset' ? 'oss-echarts' : contributions[0].id
  go({ mode, focus })
}
function groupButton(g) {
  const active = state.group === g
  return `<button data-group="${g}" aria-pressed="${active}" style="--ink:${groups[g]?.color || '#f2f6ff'}">${g === 'all' ? t('全部|All') : '<i></i>' + t(groups[g].name)}</button>`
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
  const links = n.repo ? [ext(n.repo, t('项目仓库|Repository'), 'primary')] : []
  for (const l of n.sources || []) links.push(ext(l.url, t(l.name), links.length ? '' : 'primary'))
  return `<div class="links">${links.join('')}</div>`
}
function selector(n, sub = '') {
  return `<button class="row" data-node="${n.id}" style="--tone:${groups[n.group].color}"><span class="badge">${icon(n.icon || 'code', 17)}</span><span><b>${t(n.title)}</b><small>${t(sub || n.category || groups[n.group].name)}</small></span>${icon('right', 14)}</button>`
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
  const result = await loadUpdates(projects)
  const changed = new Set()
  for (const p of projects) {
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

function renderPanel(n) {
  const project = n.kind === 'project'
  const list = project ? projects : n.kind === 'tech' ? tech : contributions
  const counter = String(list.indexOf(n) + 1).padStart(2, '0') + ' / ' + list.length
  const unit = t(
    project ? '项目档案|Project' : n.kind === 'tech' ? '技术节点|Technology' : '贡献记录|Contribution',
  )
  const header = `<div class="sectionBar"><span>${unit}</span><div><button data-step="-1" aria-label="${t('上一项|Previous')}">${icon('left', 16)}</button><code>${counter}</code><button data-step="1" aria-label="${t('下一项|Next')}">${icon('right', 16)}</button></div></div>`
  const title = `<div class="panelTitle"><span class="emblem">${icon(n.icon || (n.kind === 'oss' ? 'git' : 'code'), 26)}</span><div><small>${t(n.category || groups[n.group].name)}${n.stage ? ' · ' + t(n.stage) : ''}</small><h2>${t(n.title)}</h2></div></div>`
  let contents = ''
  if (project) {
    const rel = related(n.id)
    const toStack = state.mode === 'map'
    contents = `<p class="desc">${t(n.problem)}</p>
      <div class="flow">${n.flow.map((x) => '<span>' + t(x) + '</span>').join(icon('right', 13))}</div>
      <h3>${t('实现方式|How it works')}</h3><p>${t(n.decision)}</p>
      <h3 class="withAction">${t('技术栈|Technologies')}<button data-mode="${toStack ? 'stack' : 'map'}">${t(toStack ? '展开关系|Explore stack' : '返回全景|View map')} ${icon('right', 13)}</button></h3>
      <div class="chips">${projectChips(n)}</div>
      <details class="liveSources"><summary>${t('正在读取公开资料…|Loading public sources…')}</summary><div></div></details>
      ${sourceLinks(n)}
      ${n.id === 'asset' ? selector(byId.get('oss-echarts'), '查看 ECharts 贡献|See ECharts contribution') : ''}
      ${rel.length ? '<h3>' + t('相关项目|Shared work') + '</h3>' + rel.map((x) => selector(x.project, x.label)).join('') : ''}`
  } else if (n.kind === 'tech') {
    const used = projectsUsing(n.id)
    contents = `<p class="desc">${t(n.problem)}</p>
      <div class="links">${ext(n.url, t('技术来源|Technology source'), 'primary')}</div>
      <h3>${t('使用这个技术的项目|Used in')} · ${used.length}</h3>
      ${used.map((p) => selector(p)).join('')}
      ${n.id === 'echarts' ? selector(byId.get('oss-echarts'), '查看 ECharts 贡献|See contribution') : ''}`
  } else {
    contents = `<p class="desc">${t('以下是我向上游项目提交的改动。点击 PR 查看讨论、检查和最新合并状态。|These are my submissions to the upstream project. Open a pull request to see its reviews, checks and merge status.')}</p>
      <div class="requests">${n.requests.map((r) => ext(r.url, `<span><code>#${r.number}</code>${t(r.label)}</span>`)).join('')}</div>
      ${sourceLinks(n)}
      ${n.id === 'oss-echarts' ? '<h3>' + t('实际使用|Used in') + '</h3>' + selector(byId.get('asset')) : ''}
      <h3>${t('其他贡献|Other contributions')}</h3>
      ${contributions
        .filter((p) => p !== n)
        .map((p) => selector(p, p.requests.map((r) => '#' + r.number).join(' · ')))
        .join('')}`
  }
  const pane = $('inspector')
  pane.style.setProperty('--tone', groups[n.group].color)
  pane.innerHTML =
    header +
    title +
    contents +
    `<footer>${ext(portfolio, t('作品集|Portfolio'))}${ext(owner + 'yanglqangela/tree/main/atlas', t('图谱源码|Map source'))}${ext('https://github.com/vasturiano/3d-force-graph', '3d-force-graph')}</footer>`
  if (project) showSources(n, pane)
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
    ? `${contributions.length} ${t('个上游仓库|repositories')}  ·  ${total} ${t('个拉取请求|pull requests')}`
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
function render() {
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en'
  const n = byId.get(state.focus)
  renderHeading(n)
  $('modes').innerHTML = modes
    .map(
      (m) =>
        `<button data-mode="${m}" aria-pressed="${state.mode === m}">${icon(modeIcons[m], 17)}${t(modeNames[m])}</button>`,
    )
    .join('')
  $('search').innerHTML =
    icon('search', 16) + `<span>${t('搜索项目或技术|Find a project or tool')}</span><kbd>/</kbd>`
  $('search').setAttribute('aria-label', t('搜索项目或技术|Search projects or tools'))
  $('lang').textContent = locale === 'zh' ? 'EN' : '中文'
  $('legend').innerHTML =
    state.mode === 'map'
      ? ['all', ...tags].map(groupButton).join('') +
        `<button data-mode="stack" class="legendTool" style="--ink:${groups.tech.color}"><i></i>${t('技术|Tools')}</button>`
      : `<button data-action="home">${icon('left', 16)}${t('返回全景|All projects')}</button>`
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
    const list = current.kind === 'project' ? projects : current.kind === 'tech' ? tech : contributions
    const next = list[(list.indexOf(current) + Number(step) + list.length) % list.length]
    select(next.id)
  } else if (action === 'expand' || action === 'shrink') expandMap(!expanded)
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
  if (e.ctrlKey || e.metaKey || e.altKey) return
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
refreshProjects()
let resizeTimer
new ResizeObserver(() => {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(() => {
    updateMap()
  }, 90)
}).observe($('space'))
