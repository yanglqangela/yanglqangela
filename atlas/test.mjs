import { loadUpdates } from './live.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { NearestFilter, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { frameFor, orbitFit, avoidOcclusion, captions } from './layout.js'
import { planetPixels, ringExtent } from './planets.js'
import { world } from './worlds.js'
import { route, connect } from './orbits.js'
import { all, byId, projects, tech, projectsUsing, groups, contributions, relations } from './data.js'
import { tr, initial, normalize, search, graphFor } from './model.js'
import { table, pixel, ranked, stars, totals, statusOf, matches, statusLine, filters } from './ledger.js'
import { projectSnapshot, projectStatus } from './pr-status.js'
import progress from './progress.json' with { type: 'json' }
import { visibleProjects, catalog } from './pr-catalog.js'
import { publicStates } from './pr-live.js'
import { sprite } from './pixels.js'
import { renderCity } from './city.mjs'

test('the contribution skyline keeps one visible gold window per contribution across motion modes', () => {
  for (const mobile of [false, true]) {
    for (const count of [0, 1, 248]) {
      const data = { count, from: '2025-12-28', to: '2026-12-28' }
      const still = renderCity(data, mobile, false)
      const animated = renderCity(data, mobile, true)
      const panes = (svg) => svg.match(/id="gold-windows"[^>]* d="([^"]*)"/)[1].split('M').slice(1)
      assert.equal(panes(still).length, count)
      assert.equal(new Set(panes(still)).size, count)
      assert.deepEqual(panes(still), panes(animated))
      assert.doesNotMatch(still, /@keyframes/)
      assert.match(animated, /prefers-reduced-motion:no-preference/)
    }
  }
})

test('unique IDs, valid references, no orphaned tools', () => {
  assert.equal(all.length, byId.size)
  for (const n of all) {
    assert.ok(groups[n.group])
    assert.match(n.id, /^[a-z0-9][a-z0-9._-]*$/i)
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
    assert.ok(p.sources.length || p.privateSource)
    if (p.privateSource) assert.ok(!p.repo)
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
  assert.deepEqual(links, new Set(Object.keys(progress.requests)))
  assert.equal(links.size, totals.all)
  assert.equal(urls.length, links.size)
  assert.deepEqual(new Set(urls), links)
})
test('public PR snapshots omit monitor details and never publish unknown records', () => {
  const url = 'https://github.com/example/tool/pull/12'
  const project = { repo: 'https://github.com/example/tool', requests: [{ url }] }
  const row = {
    url,
    author: 'yanglqangela',
    isPublic: true,
    headRepository: 'yanglqangela/tool',
    state: 'OPEN',
    isDraft: true,
    workflows: [{ conclusion: 'action_required' }, { conclusion: 'action_required' }],
    checks: [],
    comments: [{ body: 'omitted' }],
  }
  const sync = (obj, previous = {}, date = '2026-12-25') =>
    projectSnapshot(
      [project],
      { [url]: obj, unlisted: row },
      previous,
      { 'example/tool': 214, unlisted: 321 },
      date,
    )
  const sample = sync(row)
  assert.deepEqual(sample.requests, { [url]: { state: 'draft', waiting: 2 } })
  assert.deepEqual(sample.stars, { 'example/tool': 214 })
  assert.deepEqual(sync(row, sample, '2026-12-26'), sample)
  for (const invalid of [
    undefined,
    { ...row, author: 'other' },
    { ...row, isPublic: false },
    { ...row, headRepository: 'someone/tool' },
    { ...row, url: 'mismatch' },
    { ...row, state: 'UNKNOWN' },
  ])
    assert.throws(() => sync(invalid))
  const closed = sync({ ...row, state: 'CLOSED' }, sample, '2026-12-26')
  assert.equal(closed.asOf, '2026-12-26')
  assert.equal(closed.starsAsOf, '2026-12-25')
  assert.deepEqual(closed.requests, {})
  assert.deepEqual(visibleProjects(closed.requests, [project]), [])
  assert.deepEqual(sync(row, closed, '2026-12-27').requests, sample.requests)
  assert.deepEqual(projectStatus(url, { ...row, state: 'CLOSED', mergedAt: '2026-12-26T10:00:00Z' }), {
    state: 'merged',
  })
})
test('check outcomes and review requirements stay independent from the merge state', () => {
  const url = 'https://github.com/example/tool/pull/2'
  const status = (workflows, fields = {}) =>
    projectStatus(url, {
      url,
      author: 'yanglqangela',
      isPublic: true,
      headRepository: 'yanglqangela/tool',
      state: 'OPEN',
      isDraft: false,
      checks: [],
      workflows: workflows.map((conclusion) => ({ conclusion })),
      ...fields,
    })
  assert.deepEqual(status([]), { state: 'open' })
  assert.deepEqual(status(['startup_failure', 'skipped']), {
    state: 'open',
    ci: 'skipped',
    startupFailure: true,
  })
  assert.deepEqual(status(['success', 'action_required'], { reviewDecision: 'REVIEW_REQUIRED' }), {
    state: 'open',
    waiting: 1,
    review: 'REVIEW_REQUIRED',
  })
  assert.equal(status(['failure', 'skipped']).ci, 'failed')
  assert.equal(status(['success']).ci, 'passed')
  const optionalJob = { checks: [{ state: 'SKIPPED', name: 'issue-triage' }] }
  assert.equal(status(['success', 'success'], optionalJob).ci, 'passed')
  assert.equal(status(['success', 'skipped'], optionalJob).ci, 'skipped')
  assert.equal(status([], optionalJob).ci, 'skipped')
  assert.equal(
    status([], {
      workflows: [
        { name: 'CI', created_at: '2026-12-27T08:47:06Z', conclusion: 'success' },
        { name: 'CI', created_at: '2026-12-27T08:12:02Z', conclusion: 'skipped' },
      ],
      checks: [{ state: 'SKIPPED', name: 'old tests' }],
    }).ci,
    'ciPassed',
  )
  assert.equal(status([], { requiredChecksMissing: ['test'] }).ci, 'missing')
  assert.equal(status(['success'], { milestone: { title: '<script>' } }).milestone, undefined)
})
test('filters count each PR once and show the same public links in both languages', () => {
  const prs = contributions.flatMap((p) => p.requests)
  assert.equal(totals.all, totals.open + totals.draft + totals.merged)
  assert.ok(!filters.includes('closed'))
  assert.equal(totals.waiting, prs.filter((r) => statusOf(r).waiting > 0).length)
  for (const lang of ['en', 'zh']) {
    const t = (s) => tr(s, lang)
    for (const filter of filters) {
      const html = table(t, pixel, 'oss-ragflow', filter)
      assert.equal((html.match(/\/pull\/\d+"/g) || []).length, totals[filter])
      for (const r of prs) {
        assert.equal(html.includes('href="' + r.url + '"'), matches(r, filter))
        assert.doesNotMatch(statusLine(r, t), /undefined|\|/)
      }
    }
  }
})
test('only verified public state changes affect the snapshot and reopening restores a project', async () => {
  const source = catalog.slice(0, 2)
  const [a, b, c, d] = source.flatMap((p) => p.requests)
  const previous = {
    asOf: '2026-12-26',
    requests: {
      [a.url]: { state: 'open', waiting: 2 },
      [b.url]: { state: 'draft' },
      [c.url]: { state: 'open' },
      [d.url]: { state: 'open' },
    },
  }
  const row = ({ url, number }, state = 'open', merged_at = null) => ({
    html_url: url,
    number,
    user: { login: 'yanglqangela', id: 162299059 },
    pull_request: { html_url: url, merged_at },
    state,
    draft: false,
  })
  const read = (current, items) =>
    publicStates(
      current,
      async () => ({ ok: true, json: async () => ({ items }) }),
      new Date('2026-12-27'),
      source,
    )
  const closed = await read(previous, [
    row(a, 'closed'),
    row(b),
    row(c, 'closed', '2026-12-27T07:10:00Z'),
    row(d, 'closed'),
  ])
  assert.deepEqual(closed.requests, { [b.url]: { state: 'open' }, [c.url]: { state: 'merged' } })
  assert.deepEqual(
    visibleProjects(closed.requests, source).map((p) => p.requests),
    [[b, c]],
  )
  const reopened = await read(closed, [row(d)])
  assert.equal(visibleProjects(reopened.requests, source).length, 2)
  assert.equal(reopened.requests[c.url].state, 'merged')
  assert.equal(await read(previous, [row(a), { ...row(d, 'closed'), user: { login: 'other' } }]), previous)
  await assert.rejects(read(previous, [{ ...row(a), pull_request: {} }]))
  await assert.rejects(publicStates(previous, async () => ({ ok: false })))
  assert.equal(previous.requests[a.url].waiting, 2)
})
test('new external PRs are discovered across pages and personal work stays separate', async () => {
  const row = (repo, number, fields = {}) => {
    const html_url = 'https://github.com/' + repo + '/pull/' + number
    return {
      html_url,
      number,
      title: 'Fix <img onerror="boom"> | #42',
      user: { login: 'yanglqangela', id: 162299059 },
      state: 'open',
      draft: false,
      pull_request: { html_url, merged_at: null },
      ...fields,
    }
  }
  const known = row('apache/echarts', 999999)
  const newProject = row('someone/echarts', 7, { draft: true })
  const mine = row('yanglqangela/example', 1)
  const first = Array.from({ length: 100 }, (_, i) => row('hidden/example', i + 1, { state: 'closed' }))
  const second = [
    known,
    newProject,
    mine,
    known,
    row('someone/ignored', 3, { user: { login: 'other', id: 1 } }),
    row('evil/..', 9),
    row('sample/archive', 3, { repository_visibility: 'private' }),
  ]
  const seen = []
  const request = async (url, opts) => {
    const query = new URL(url).searchParams
    assert.match(query.get('q'), /is:public author:yanglqangela/)
    assert.equal(opts.credentials, 'omit')
    seen.push(query.get('page'))
    return { ok: true, json: async () => ({ total_count: 107, items: seen.length === 1 ? first : second }) }
  }
  const previous = { requests: {}, stars: {} }
  const data = await publicStates(previous, request)
  assert.deepEqual(seen, ['1', '2'])
  assert.deepEqual(Object.keys(data.requests), [known.html_url, newProject.html_url])
  assert.deepEqual(Object.keys(data.personal), [mine.html_url])
  assert.equal(data.requests[newProject.html_url].state, 'draft')
  const live = visibleProjects(data.requests)
  assert.equal(live.length, 2)
  assert.equal(new Set(live.map((n) => n.id)).size, 2)
  assert.ok(live.every((p) => !/[<>|]/.test(p.requests[0].label)))
  const again = await publicStates(data, async () => ({
    ok: true,
    json: async () => ({ items: [{ ...newProject, state: 'closed' }] }),
  }))
  assert.deepEqual(Object.keys(again.requests), [known.html_url])
  assert.deepEqual(again.personal, data.personal)
})
test('project cards, index icons and the public contribution list are consistent', async () => {
  const md = await readFile('../README.md', 'utf8')
  const featured = ['docqa', 'dosh', 'research', 'asset', 'offer', 'skills']
  assert.equal((md.match(/<img src="\.\/assets\/card-/g) || []).length, featured.length)
  assert.equal((md.match(/srcset="\.\/assets\/card-[\w-]+-mobile\.png"/g) || []).length, featured.length)
  assert.equal(new Set(projects.map((p) => sprite(p.id))).size, projects.length)
  for (const p of projects) assert.equal(md.includes('assets/oss/' + p.id + '.svg'), featured.includes(p.id))
  assert.match(sprite('repo-new-example'), /crispEdges/)
  assert.doesNotMatch(md, /status=closed|state-closed|\d+ closed/)
  for (const p of catalog) {
    const shown = contributions.find((x) => x.id === p.id)
    assert.equal(byId.has(p.id), !!shown)
    for (const r of p.requests) assert.equal(md.includes('"' + r.url + '"'), !!progress.requests[r.url])
  }
})
test('untrusted hash parameters normalize to known graph nodes', () => {
  for (const s of [{}, { focus: '__proto__' }, { mode: 'open', focus: '<script>' }])
    assert.deepEqual(normalize(s), initial)
  assert.equal(normalize({ focus: 'fastapi', mode: 'open' }).mode, 'stack')
  if (byId.has('oss-echarts')) assert.equal(normalize({ focus: 'oss-echarts', mode: 'stack' }).mode, 'open')
  assert.equal(normalize({ focus: 'radar', group: 'life' }).group, 'all')
})
test('the contribution table prioritizes upstream merges, then stars, and keeps personal merges separate', async () => {
  const md = await readFile('../README.md', 'utf8')
  const tableMd = md.split('<!-- upstream-projects -->')[1].split('<!-- /upstream-projects -->')[0]
  const [highlights, full] = tableMd.split(/<details>\s*<summary><strong>View all contributions<\/strong>/)
  assert.ok(full)
  const merged = Object.keys(progress.requests).filter((url) => progress.requests[url].state === 'merged')
  const visible = [...highlights.matchAll(/href="(https:\/\/github\.com\/[^"]+\/pull\/\d+)"/g)].map((m) => m[1])
  assert.deepEqual(visible.sort(), merged.sort())
  assert.equal(visible.length, totals.merged)
  const widget = table((s) => tr(s, 'zh'), pixel, 'oss-echarts')
  const order = ranked.map((n) => [
    Number(n.requests.some((r) => statusOf(r).state === 'merged')),
    stars(n) === '—' ? -1 : Number(stars(n).replaceAll(',', '')),
  ])
  assert.ok(order.every(([, n]) => Number.isSafeInteger(n)))
  assert.deepEqual(
    order,
    [...order].sort(([a, x], [b, y]) => b - a || y - x),
  )
  assert.equal((widget.match(/<details open>/g) || []).length, Number(byId.has('oss-echarts')))
  assert.doesNotMatch(tableMd, /Merged PRs|\/yanglqangela\/(?:agent|first)\/pull\//)
  for (const html of [widget, full]) {
    assert.equal((html.match(/<summary>/g) || []).length, contributions.length)
    for (const p of contributions) {
      assert.ok(html.includes(stars(p)))
      for (const r of p.requests) {
        assert.ok(html.includes('href="' + r.url + '"'))
        assert.ok(html.includes('>#' + r.number + '</a>'))
      }
    }
  }
  for (const url of ['agent/pull/1', 'first/pull/3']) assert.ok(md.includes('/yanglqangela/' + url))
})
test('Chinese, English, dependency and PR discovery', () => {
  assert.equal(search('FastAPI')[0].id, 'fastapi')
  assert.equal(search('算力资产')[0].id, 'asset')
  assert.equal(search('#22084')[0]?.id, byId.get('oss-echarts')?.id)
  assert.ok(search('LangGraph').find((n) => n.id === 'offer'))
  assert.equal(search('zz-no-such-tool').length, 0)
})
test('DOHX holds the overview center when opening another project, including DO&SH', () => {
  assert.equal(initial.focus, 'dohx')
  assert.equal(normalize({ focus: 'space' }).focus, 'dohx')
  assert.equal(search('帝欧焕新')[0].id, 'dohx')
  assert.equal(search('dohx')[0].id, 'dohx')
  for (const compact of [false, true])
    for (const focus of ['dohx', 'dosh', 'docqa']) {
      const { nodes } = graphFor({ ...initial, focus }, compact)
      const center = nodes.find((n) => n.id === 'dohx')
      assert.equal(Math.hypot(...center.anchor), 0)
      assert.deepEqual(
        nodes.filter((n) => n.rings).map((n) => n.id),
        ['dohx'],
      )
      assert.ok(center.radius > nodes.find((n) => n.id === 'dosh').radius)
      assert.equal(nodes.find((n) => n.focus).id, focus)
    }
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

test('pixel planets keep a stable silhouette, moving terrain and depth on both sides of the rings', () => {
  const { nodes } = graphFor(initial)
  const { side, paint } = planetPixels(nodes.find((n) => n.id === 'dohx'))
  const pixels = paint().slice()
  const depths = (data) => data.filter((_, i) => i % 4 === 3)
  const depth = depths(pixels)
  assert.equal(depth[0], 0)
  assert.ok(depth[(side / 2) * (side + 1)] > 128)
  assert.ok(depth.some((z) => z > 0 && z < 128))
  assert.ok(depth.some((z) => z > 192))
  assert.notDeepEqual(paint(undefined, 7), pixels)
  assert.deepEqual(depths(paint(undefined, 7)), depth)
  const camera = new PerspectiveCamera()
  camera.rotation.x = 0.9
  camera.updateMatrixWorld()
  assert.notDeepEqual(depths(paint(camera.matrixWorldInverse.elements)), depth)
  assert.deepEqual(paint(), pixels)
})

test('3D worlds pick the sphere only and release their pixel texture', () => {
  const node = graphFor(initial).nodes.find((n) => n.id === 'dohx')
  const body = world(node, { value: 0 })
  const pick = (x) =>
    new Raycaster(new Vector3(x, 0, 4 * node.radius), new Vector3(0, 0, -1)).intersectObject(body)
  assert.ok(pick(0).length)
  assert.equal(pick(node.radius * 1.5).length, 0)
  const surface = body.children.find((obj) => obj.material.uniforms.globe)
  const texture = surface.material.uniforms.globe.value
  assert.equal(texture.magFilter, NearestFilter)
  const camera = new PerspectiveCamera()
  surface.onBeforeRender(null, null, camera)
  assert.deepEqual(texture.image.data, planetPixels(node).paint())
  let released = false
  texture.addEventListener('dispose', () => (released = true))
  body.traverse((obj) => {
    obj.geometry.dispose()
    obj.material.dispose()
  })
  assert.ok(released)
})

test('captions avoid the projected rings even outside the solid planet', () => {
  const center = { n: { rings: true, focus: true }, x: 180, y: 180, r: 50, z: 5, hw: 40, hh: 10 }
  const tool = { n: { dot: true }, x: 280, y: 140, r: 9, z: 4, hw: 24, hh: 8 }
  captions([center, tool], { w: 360, h: 380, top: 32, bottom: 48 })
  const [rx, ry] = ringExtent()
  assert.ok(tool.tx !== undefined)
  assert.ok(Math.abs(tool.tx - center.x) > center.r * rx + tool.hw ||
    Math.abs(tool.ty - center.y) > center.r * ry + tool.hh)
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

const mockPortfolio = (...projects) => JSON.stringify({ schemaVersion: 1, projects })
const selected = (...ids) => ids.map((id) => byId.get(id))
test('one request per public file, no credentials and no derived URLs', async () => {
  const seen = new Set()
  const options = []
  const results = await loadUpdates(projects, async (url, opts) => {
    seen.add(url)
    options.push(opts)
    throw Error('offline')
  })
  assert.equal(seen.size, 7)
  assert.equal(seen.size, options.length)
  for (const url of seen)
    assert.match(url, /^https:\/\/raw\.githubusercontent\.com\/yanglqangela\/[\w-]+\/main\//)
  for (const opts of options) {
    assert.equal(opts.credentials, 'omit')
    assert.equal(opts.redirect, 'error')
    assert.equal(opts.referrerPolicy, 'no-referrer')
    assert.equal(opts.headers, undefined)
  }
  for (const p of projects) {
    assert.deepEqual(results.get(p.id).tech, p.tech)
    assert.ok(results.get(p.id).sources.every((s) => !s.ok))
  }
})
test('public case notes cannot replace either private implementation with a prototype', async () => {
  const pair = selected('dohx', 'dosh')
  const result = await loadUpdates(pair, async (url) => {
    assert.ok(url.endsWith('/job-radar/main/content/portfolio.json'))
    return new Response(
      mockPortfolio(
        { slug: 'dohx-main', pitch: 'old prototype', stack: ['Express', 'React'] },
        { slug: 'dosh-global', pitch: '品牌案例', stack: ['Next.js'] },
      ),
    )
  })
  for (const p of pair) {
    assert.ok(p.privateSource && !p.repo)
    assert.deepEqual(result.get(p.id).tech, p.tech)
    assert.ok(p.sources.every((s) => s.url.startsWith('https://yanglqangela.github.io/job-radar/')))
  }
  assert.equal(result.get('dohx').zh, undefined)
  assert.equal(result.get('dohx').sources.length, 0)
  assert.equal(result.get('dosh').zh, '品牌案例')
  for (const id of ['spring', 'java', 'mysql', 'redis', 'mybatis', 'vue', 'uni', 'react'])
    assert.ok(pair[0].tech.includes(id))
  for (const id of ['next', 'langchain', 'fastapi', 'postgres', 'sqlalchemy', 'minio'])
    assert.ok(pair[1].tech.includes(id))
})
test('live summary and known technology edges follow the public source in both directions', async () => {
  const [project] = selected('skills')
  const fallback = project.tech
  const pitch = '跨品牌线索管理'
  const mock = async () =>
    new Response(
      mockPortfolio({
        slug: 'skillshub',
        pitch,
        pitchEn: 'Buyer inquiries',
        stack: ['Redis', 'Vue 3', 'vue', 'Fake toolkit'],
        links: [{ url: 'https://example.org' }],
      }),
    )
  const result = (await loadUpdates([project], mock)).get(project.id)
  assert.equal(result.zh, pitch)
  assert.equal(result.en, 'Buyer inquiries')
  assert.deepEqual(result.tech, ['vue', 'redis'])
  assert.ok(result.sources.every((s) => s.url.startsWith('https://github.com/yanglqangela/')))
  try {
    project.tech = result.tech
    assert.ok(graphFor({ mode: 'stack', focus: 'redis' }).links.some((x) => x.source === project.id))
    assert.ok(!graphFor({ mode: 'stack', focus: project.id }).nodes.some((x) => x.id === 'vite'))
    assert.ok(search('redis').includes(project))
    assert.ok(!search('vite').includes(project))
  } finally {
    project.tech = fallback
  }
})
test('requirements, package dependencies and a public project record contribute separate evidence', async () => {
  const [project] = selected('radar')
  const result = (
    await loadUpdates([project], async (url) => {
      if (url.endsWith('portfolio.json'))
        return new Response(
          mockPortfolio({ slug: 'job-radar', pitch: '岗位匹配', stack: ['React', 'Python'] }),
        )
      if (url.endsWith('requirements.txt'))
        return new Response('sqlalchemy[asyncio]==2.0\n# pypdf\nTavily-Python>=0.5')
      return new Response(
        JSON.stringify({
          dependencies: { react: '18', echarts: '6' },
          devDependencies: { typescript: '5', vite: '6' },
        }),
      )
    })
  ).get('radar')
  assert.equal(result.sources.length, 3)
  assert.deepEqual(
    new Set(result.tech),
    new Set(['react', 'python', 'ts', 'echarts', 'vite', 'bm25', 'sqlalchemy', 'tavily']),
  )
  assert.equal(result.tech.length, 8)
})
test('a missing, malformed or oversized source preserves existing links while other files can update', async () => {
  const [project] = selected('offer')
  for (const failed of [
    () => new Response('forbidden', { status: 403 }),
    () => new Response('{'),
    () => new Response('x'.repeat(262145)),
    () => new Response('{"schemaVersion":2,"projects":[]}'),
  ]) {
    const result = (
      await loadUpdates([project], async (url) => {
        if (url.endsWith('portfolio.json')) return failed()
        if (url.endsWith('pom.xml'))
          return new Response(
            '<project><artifactId>spring-boot-starter-web</artifactId><!-- <artifactId>redis</artifactId> --></project>',
          )
        return new Response('pypdf>=5\nFastAPI')
      })
    ).get('offer')
    assert.deepEqual(result.tech, [...project.tech, 'pypdf'])
    assert.deepEqual(
      result.sources.map((s) => s.ok),
      [false, true, true],
    )
    assert.equal(result.zh, undefined)
  }
})
test('ambiguous or incompatible project records cannot replace curated content', async () => {
  const item = { slug: 'skillshub', pitch: '技能管理', stack: ['Vue 3'] }
  for (const data of [
    mockPortfolio(item, item),
    mockPortfolio({ ...item, stack: [null] }),
    mockPortfolio({ ...item, slug: 'unknown' }),
    mockPortfolio({ ...item, pitch: 'x'.repeat(341) }),
  ]) {
    const [project] = selected('skills')
    const result = (await loadUpdates([project], async () => new Response(data))).get('skills')
    assert.deepEqual(result.tech, project.tech)
    assert.equal(result.zh, undefined)
  }
})
test('the six curated cards stay independent from the number of projects and public PRs', async () => {
  const md = await readFile('../README.md', 'utf8')
  const rows = md
    .split('<p align="center">')
    .find((row) => row.includes('card-docqa'))
    .split('</p>')[0]
    .split('<br>')
  const pairs = [
    ['docqa', 'dosh'],
    ['tokenstock', 'compute'],
    ['offerpilot', 'skillshub'],
  ]
  assert.equal(rows.length, pairs.length)
  for (const [index, row] of rows.entries()) {
    const cards = [
      ...row.matchAll(
        /<a href="(https:\/\/[^"]+)"><picture><source media="\(max-width: 600px\)" srcset="\.\/assets\/card-([\w-]+)-mobile.png"><img src="\.\/assets\/card-\2.png" width="(\d+)%" alt="[^"]+">/g,
      ),
    ]
    assert.deepEqual(
      cards.map((card) => card[2]),
      pairs[index],
    )
    assert.equal(
      cards.reduce((t, v) => t + Number(v[3]), 0),
      98,
    )
    for (const [, url, name, width] of cards) {
      assert.ok(
        projects.some(
          (p) =>
            p.repo === url ||
            p.sources.some((s) => s.url === url) ||
            url === 'https://yanglqangela.github.io/yanglqangela/#focus=' + p.id,
        ),
      )
      for (const mobile of [false, true]) {
        const png = await readFile('../assets/card-' + name + (mobile ? '-mobile' : '') + '.png')
        assert.equal(png.readUInt32BE(16), Number(width) * (mobile ? 12 : 24))
        assert.equal(png.readUInt32BE(20), mobile ? 436 : 396)
      }
    }
  }
})
