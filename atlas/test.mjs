import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PerspectiveCamera } from 'three'
import { frameFor, orbitFit, avoidOcclusion, captions } from './layout.js'
import { route, connect } from './orbits.js'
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

for (const compact of [true, false]) {
  test(`${compact ? 'Phone' : 'Desktop'} project map stays separated and in frame through a full orbit`, () => {
    const graph = graphFor({ ...initial, focus: 'crm' }, compact)
    const frame = compact ? frameFor(graph, 375, 530, 96, 48) : frameFor(graph, 1024, 760, 93, 58)
    const cam = new PerspectiveCamera()
    const maxY = (frame.h - frame.top - frame.bottom) / 2
    const depths = graph.nodes.filter((n) => n.kind === 'project').map((n) => n.z)
    assert.ok(Math.max(...depths) - Math.min(...depths) > graph.bounds[0] * 0.46)
    for (let yaw = 0; yaw < 360; yaw += 5) {
      for (let pitch = -72; pitch <= 72; pitch += 18) {
        cam.position.setFromSphericalCoords(graph.eye, ((90 - pitch) * Math.PI) / 180, (yaw * Math.PI) / 180)
        cam.lookAt(0, 0, 0)
        cam.updateMatrixWorld()
        const m = cam.matrixWorldInverse.elements
        const zoom = orbitFit(graph, frame, m)
        avoidOcclusion(graph, frame, m, zoom)
        const points = []
        for (const n of graph.nodes) {
          const [x, y, z] = n.target
          const depth = graph.eye - m[2] * x - m[6] * y - m[10] * z
          const expected = graph.eye - m[2] * n.x - m[6] * n.y - m[10] * n.z
          assert.ok(Math.abs(depth - expected) < 1e-6)
          const s = (zoom * frame.scale * graph.eye) / depth
          const u = s * (m[0] * x + m[4] * y + m[8] * z)
          const v = s * (m[1] * x + m[5] * y + m[9] * z)
          const r = n.radius * s
          assert.ok(Math.abs(u) + r < frame.w / 2 && Math.abs(v) + r < maxY, n.id)
          for (const p of points)
            assert.ok(Math.hypot(p.u - u, p.v - v) > r + p.r, [n.id, p.id, yaw, pitch].join(' '))
          points.push({ u, v, r, id: n.id })
        }
      }
    }
  })
}

test('captions move away from other planets and reserve the selected label', () => {
  const p = (x, y, z, r, focus = false) => ({ x, y, z, r, n: { focus }, hw: 36, hh: 11 })
  const points = [p(100, 104, 80, 22, true), p(102, 150, 120, 15), p(128, 104, 144, 12), p(100, 103, 160, 4)]
  const placed = captions(points, { w: 360, h: 380, top: 32, bottom: 48 })
  const selected = placed.find((p) => p.n.focus)
  assert.ok(selected.ty < selected.y - selected.r)
  assert.ok(placed.find((p) => p.z === 160).covered)
  for (const p of placed.filter((p) => p.tx !== undefined)) {
    for (const other of points) {
      if (other === p || other.covered) continue
      const d = Math.hypot(
        Math.max(0, Math.abs(p.tx - other.x) - p.hw),
        Math.max(0, Math.abs(p.ty - other.y) - p.hh),
      )
      assert.ok(d >= other.r)
    }
  }
})

test('custom 3D routes become visible on the first valid update and follow their endpoints', () => {
  const graph = graphFor(initial)
  const edge = graph.links.find((e) => e.hot)
  const start = graph.nodes.find((n) => n.id === edge.source)
  const end = graph.nodes.find((n) => n.id === edge.target)
  const obj = route(edge, { value: 0 })
  obj.visible = false
  const resolved = { ...edge, source: start, target: end }
  assert.equal(connect(obj, { start, end }, resolved), true)
  assert.ok(obj.visible)
  const { uniforms } = obj.material
  assert.deepEqual(uniforms.startPos.value.toArray(), start.anchor)
  assert.deepEqual(uniforms.endPos.value.toArray(), end.anchor)
  assert.ok(uniforms.lift.value.length() > 0)
  connect(obj, { start: { ...start, x: 88 }, end }, resolved)
  assert.equal(uniforms.startPos.value.x, 88)
  obj.geometry.dispose()
  obj.material.dispose()
})
