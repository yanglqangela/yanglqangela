import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { all, byId, projects, tech, projectsUsing, groups, contributions, relations } from './data.js'
import { tr, initial, normalize, search, graphFor } from './model.js'

test('unique IDs, valid references, no orphaned tools', () => {
  assert.equal(all.length, byId.size)
  for (const n of all) {
    assert.ok(groups[n.group])
    assert.match(n.id, /^[a-z0-9][a-z0-9.-]*$/i)
    for (const lang of ['zh', 'en']) assert.ok(tr(n.title, lang))
  }
  for (const t of tech) {
    assert.ok(projectsUsing(t.id).length, t.id)
    assert.equal(new URL(t.url).protocol, 'https:')
  }
  for (const p of projects) {
    assert.equal(p.tech.length, new Set(p.tech).size)
    assert.equal(p.flow.length, 3)
    assert.ok(p.pos.every(Number.isFinite))
    assert.ok(p.sources.length)
    for (const id of p.tech) assert.equal(byId.get(id).kind, 'tech')
    for (const s of p.sources) assert.equal(new URL(s.url).protocol, 'https:')
  }
  for (const [a, b, label] of relations) {
    assert.equal(byId.get(a).kind, 'project')
    assert.equal(byId.get(b).kind, 'project')
    assert.ok(label)
  }
})
test('every upstream contribution corresponds to an existing PR in the profile', async () => {
  const md = await readFile('../README.md', 'utf8')
  const links = new Set(
    [...md.matchAll(/https:\/\/github.com\/(?!yanglqangela\/)[\w.-]+\/[\w.-]+\/pull\/\d+/g)].map((m) => m[0]),
  )
  const urls = contributions.flatMap((n) => n.requests.map((r) => r.url))
  assert.equal(links.size, 14)
  assert.equal(urls.length, links.size)
  assert.deepEqual(new Set(urls), links)
})
test('untrusted hash parameters normalize to known graph nodes', () => {
  for (const s of [{}, { focus: '__proto__' }, { mode: 'open', focus: '<script>' }])
    assert.deepEqual(normalize(s), initial)
  assert.equal(normalize({ focus: 'fastapi', mode: 'open' }).mode, 'stack')
  assert.equal(normalize({ focus: 'oss-echarts', mode: 'stack' }).mode, 'open')
  assert.equal(normalize({ focus: 'radar', group: 'life' }).group, 'all')
})
test('Chinese, English, dependency and PR discovery', () => {
  assert.equal(search('FastAPI')[0].id, 'fastapi')
  assert.equal(search('算力资产')[0].id, 'asset')
  assert.equal(search('#22084')[0].id, 'oss-echarts')
  assert.ok(search('LangGraph').find((n) => n.id === 'offer'))
  assert.equal(search('zz-no-such-tool').length, 0)
})
for (const compact of [false, true]) {
  test(
    (compact ? 'Mobile' : 'Desktop') + ' graph has valid positions, resolvable edges and no isolated nodes',
    () => {
      const views = projects.flatMap((n) =>
        ['all', n.group].map((group) => ({ mode: 'map', focus: n.id, group })),
      )
      views.push(...all.map((n) => ({ mode: 'stack', focus: n.id })))
      for (const v of views) {
        const { nodes, links } = graphFor(v, compact)
        assert.equal(nodes.length, new Set(nodes.map((n) => n.id)).size)
        assert.equal(nodes.filter((n) => n.focus).length, 1)
        for (const n of nodes) {
          assert.ok([n.x, n.y, n.z].every(Number.isFinite), n.id)
          assert.ok(
            links.some((l) => l.source === n.id || l.target === n.id),
            [v.focus, v.group, n.id].join('/'),
          )
        }
        for (const l of links) {
          assert.ok(nodes.some((n) => n.id === l.source))
          assert.ok(nodes.some((n) => n.id === l.target))
          if (l.type === 'uses') assert.ok(byId.get(l.source).tech.includes(l.target))
        }
      }
    },
  )
}
test('every project–tool relationship can be explored in either direction', () => {
  for (const p of projects) {
    const g = graphFor({ mode: 'stack', focus: p.id })
    assert.deepEqual(
      g.links.map((l) => l.target),
      p.tech,
    )
    for (const id of p.tech) {
      const tools = graphFor({ mode: 'stack', focus: id })
      assert.ok(tools.links.some((l) => l.target === id && l.source === p.id))
    }
  }
})
test('a simulated layout cannot mutate later views', () => {
  const g = graphFor(initial)
  g.nodes[0].x = Infinity
  g.links[0].source = { id: '__test__' }
  const next = graphFor(initial)
  assert.ok(Number.isFinite(next.nodes[0].x))
  assert.equal(typeof next.links[0].source, 'string')
})
