import { projects, tech, groups, byId, relations, projectsUsing, contributions, owner, all } from './data.js'
import { arrange } from './layout.js'

export function tr(s, locale) {
  const [cn, en] = String(s || '').split('|')
  return locale === 'en' && en ? en : cn
}
export const tags = ['ai', 'work', 'life', 'discovered', 'lab']
export const modes = ['map', 'stack', 'open']
export const initial = { mode: 'map', focus: 'dohx', group: 'all' }
export function normalize(state) {
  if (
    state.mode === 'open' &&
    state.focus?.startsWith?.('oss-') &&
    !byId.has(state.focus) &&
    contributions.length
  )
    return { mode: 'open', focus: contributions[0].id, group: 'all' }
  const item = byId.get(state.focus === 'space' ? 'dohx' : state.focus)
  if (!item) return { ...initial }
  if (item.kind === 'oss') return { mode: 'open', focus: item.id, group: 'all' }
  if (item.kind === 'tech' || state.mode === 'stack') return { mode: 'stack', focus: item.id, group: 'all' }
  return {
    mode: 'map',
    focus: item.id,
    group: tags.includes(state.group) && state.group === item.group ? state.group : 'all',
  }
}
export function search(q) {
  const parts = q.toLowerCase().trim().split(/\s+/)
  return all
    .filter(
      (n) =>
        (n.kind !== 'tech' || projectsUsing(n.id).length > 0) &&
        parts.every((k) =>
          [
            n.id,
            n.title,
            n.category,
            groups[n.group].name,
            n.repo,
            n.summary,
            ...(n.evidence ? [n.problem] : []),
            ...(n.tech?.map((id) => byId.get(id).title) ?? []),
            ...(n.requests?.map((r) => '#' + r.number + ' ' + r.label) ?? []),
          ].some((f) => f && f.toLowerCase().includes(k)),
        ),
    )
    .sort(
      (a, b) =>
        Number(b.title.toLowerCase().includes(parts[0])) - Number(a.title.toLowerCase().includes(parts[0])),
    )
}
// Retain the original composition. Only insert discovered nodes into vacant
// projected positions. The selected project always has a place, even when
// there are more results than fit in the current view.
function visible(items, focus, limit) {
  const index = items.findIndex((n) => n.id === focus)
  if (index < limit) return items.slice(0, limit)
  return [...items.slice(0, limit - 1), items[index]]
}
function freeSlot(nodes, compact, tool) {
  const width = compact ? 161 : 394
  const height = compact ? 232 : 239
  const step = compact ? 22 : 36
  let best = -Infinity,
    slot
  for (let x = -width; x <= width; x += step) {
    for (let y = -height; y <= height; y += step) {
      const gap = Math.min(
        ...nodes.map((n) => Math.hypot(x - n.x, y + n.y) - (n.kind === 'project' ? step : 0)),
      )
      if (gap <= best) continue
      best = gap
      slot = [x, y, (tool ? -1 : 1) * (compact ? 73 : 155)]
    }
  }
  return slot
}
const hub = {
  id: 'hub',
  title: 'yanglqangela',
  kind: 'hub',
  group: 'oss',
  icon: 'git',
  url: owner.slice(0, -1),
}
const mobilePos = {
  dohx: [0, 0, 0],
  docqa: [53, 207, 37],
  offer: [-147, -171, 82],
  radar: [-159, 34, -77],
  research: [-137, 178, 87],
  asset: [53, -154, 119],
  crm: [139, -35, 44],
  dosh: [137, 105, -68],
  skills: [-21, 125, -124],
  spring: [-34, -115, -65],
  learn: [158, -219, -29],
  paw: [-42, -234, -85],
  fastapi: [62, -72, -135],
  langgraph: [-119, -75, -88],
  react: [-83, 62, 124],
  ts: [60, 57, 144],
  vue: [147, 28, -134],
}
export function graphFor(view, compact = false) {
  const { mode, focus, group } = normalize(view)
  const item = byId.get(focus)
  const nodes = [],
    links = [],
    present = new Map()
  const add = (obj, pos, big = false) => {
    const [x, y, z] = pos
    const node = { ...obj, x, y: -y, z, anchor: [x, -y, z], big, color: groups[obj.group].color }
    nodes.push(node)
    present.set(obj.id, node)
  }
  const link = (a, b, type) => links.push({ source: a, target: b, type })
  function orbit(items, type, start = -Math.PI / 2, stretch = 1) {
    items.forEach((n, i) => {
      const angle = start + (i * Math.PI * 2) / items.length
      const w = compact ? 157 : 345,
        h = compact ? 221 : 219
      const radius = (i % 2 ? 0.94 : 1.03) * stretch
      const depth = Math.sin(2 * angle + 0.6) * (compact ? 95 : 220)
      add(n, [w * radius * Math.cos(angle), h * radius * Math.sin(angle), depth], true)
      link(nodes[0].id, n.id, type)
    })
  }
  if (mode === 'open') {
    add(hub, [0, 0, 65], true)
    orbit(contributions, 'pr')
  } else if (mode === 'stack') {
    add(item, [0, 0, 54], true)
    const isTool = item.kind === 'tech'
    const items = isTool ? projectsUsing(item.id) : item.tech.map((id) => byId.get(id))
    orbit(items, 'uses', items.length < 3 ? -0.4 : undefined, items.length === 1 ? 0.8 : 1)
    if (isTool) for (const l of links) [l.source, l.target] = [l.target, l.source]
  } else if (group !== 'all') {
    const shown = visible(
      projects.filter((n) => n.group === group),
      focus,
      7,
    )
    const tools = [...new Set(shown.flatMap((n) => n.tech))]
    tools.sort(
      (a, b) =>
        shown.filter((n) => n.tech.includes(b)).length - shown.filter((n) => n.tech.includes(a)).length,
    )
    const primary = shown.flatMap((p) => p.tech.slice(0, shown.length === 2 ? 3 : 1))
    const outer = [...new Set([...primary, ...tools])].slice(0, compact ? 7 : 9)
    function ring(ids, w, h, offset) {
      ids.forEach((n, i) => {
        const a = offset + (Math.PI * 2 * i) / ids.length
        add(n, [w * Math.cos(a), h * Math.sin(a), (compact ? 100 : 202) * Math.cos(2 * a + 0.45)])
      })
    }
    ring(shown, compact ? 75 : 169, compact ? 101 : 112, shown.length === 2 ? 0 : -Math.PI / 2)
    ring(
      outer.map((t) => byId.get(t)),
      compact ? 156 : 374,
      compact ? 221 : 248,
      -Math.PI / 2 + 0.22,
    )
    for (const p of shown) for (const id of p.tech) if (present.has(id)) link(p.id, id, 'uses')
  } else {
    for (const n of [...projects, ...tech]) {
      const pos = compact ? mobilePos[n.id] : n.pos
      if (pos && (n.kind !== 'tech' || projectsUsing(n.id).length)) add(n, pos)
    }
    const fresh = [
      ...visible(
        projects.filter((n) => n.group === 'discovered'),
        focus,
        compact ? 2 : 3,
      ),
      ...visible(
        projects.filter((n) => n.group === 'lab'),
        focus,
        compact ? 3 : 4,
      ),
    ]
    for (const p of fresh) {
      const side =
        compact &&
        p.id === 'repo-myagentstudy' &&
        (fresh.some((n) => n.group === 'discovered') ? [-171, -39, 68] : [-164, 113, 68])
      add(p, side || freeSlot(nodes, compact, false))
      if (!p.tech.some((id) => present.has(id))) {
        add(byId.get(p.tech[0]), freeSlot(nodes, compact, true))
      }
    }
    for (const p of projects)
      if (present.has(p.id))
        for (const id of p.tech) {
          if (present.has(id)) link(p.id, id, 'uses')
        }
  }
  if (mode === 'map')
    for (const [a, b] of relations)
      if (present.has(a) && present.has(b)) {
        if (!compact || a === 'paw' || a === focus || b === focus || group !== 'all') link(a, b, 'theme')
      }
  const active = new Set([focus])
  for (const edge of links) {
    edge.hot = edge.source === focus || edge.target === focus
    if (edge.hot) {
      active.add(edge.source)
      active.add(edge.target)
    }
    edge.color = present.get(edge.source === 'hub' ? edge.target : edge.source).color
  }
  for (const n of nodes) {
    n.active = active.has(n.id) || n.kind === 'hub'
    n.focus = n.id === focus
  }
  return { nodes, links, ...arrange(nodes, compact, mode, group) }
}
