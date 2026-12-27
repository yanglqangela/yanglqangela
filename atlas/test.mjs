import { loadUpdates } from './live.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PerspectiveCamera } from 'three'
import { frameFor, orbitFit, avoidOcclusion, captions } from './layout.js'
import { route, connect } from './orbits.js'
import { all, byId, projects, tech, projectsUsing, groups, contributions, relations } from './data.js'
import { tr, initial, normalize, search, graphFor } from './model.js'
import { table, pixel, ranked, stars, totals, statusOf, matches, statusLine, filters } from './ledger.js'
import { projectSnapshot, projectStatus } from './pr-status.js'
import progress from './progress.json' with { type: 'json' }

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
  assert.deepEqual(closed.requests[url], { state: 'closed' })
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
  assert.equal(status([], { requiredChecksMissing: ['test'] }).ci, 'missing')
  assert.equal(status(['success'], { milestone: { title: '<script>' } }).milestone, undefined)
})
test('filters count each PR once and show the same public links in both languages', () => {
  const prs = contributions.flatMap((p) => p.requests)
  assert.equal(totals.all, totals.open + totals.draft + totals.closed + totals.merged)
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
test('untrusted hash parameters normalize to known graph nodes', () => {
  for (const s of [{}, { focus: '__proto__' }, { mode: 'open', focus: '<script>' }])
    assert.deepEqual(normalize(s), initial)
  assert.equal(normalize({ focus: 'fastapi', mode: 'open' }).mode, 'stack')
  assert.equal(normalize({ focus: 'oss-echarts', mode: 'stack' }).mode, 'open')
  assert.equal(normalize({ focus: 'radar', group: 'life' }).group, 'all')
})
test('the contribution table groups actual PRs in descending star order and keeps personal merges separate', async () => {
  const md = await readFile('../README.md', 'utf8')
  const tableMd = md.split('<!-- upstream-projects -->')[1].split('<!-- /upstream-projects -->')[0]
  const widget = table((s) => tr(s, 'zh'), pixel, 'oss-echarts')
  const totals = ranked.map((n) => Number(stars(n).replaceAll(',', '')))
  assert.ok(totals.every(Number.isSafeInteger))
  assert.deepEqual(
    totals,
    [...totals].sort((a, b) => b - a),
  )
  assert.equal((widget.match(/<details open>/g) || []).length, 1)
  assert.ok(widget.includes('<a href="https://github.com/apache/echarts/pull/22084"'))
  assert.doesNotMatch(tableMd, /Merged PRs|\/yanglqangela\/(?:agent|first)\/pull\//)
  for (const html of [widget, tableMd]) {
    assert.equal((html.match(/<summary>/g) || []).length, contributions.length)
    for (const p of contributions) {
      assert.ok(html.includes(stars(p)))
      for (const r of p.requests) assert.ok(html.includes('>#' + r.number + '</a>'))
    }
  }
  for (const url of ['agent/pull/1', 'first/pull/3']) assert.ok(md.includes('/yanglqangela/' + url))
})
test('Chinese, English, dependency and PR discovery', () => {
  assert.equal(search('FastAPI')[0].id, 'fastapi')
  assert.equal(search('算力资产')[0].id, 'asset')
  assert.equal(search('#22084')[0].id, 'oss-echarts')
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
test('home page provides a balanced pair of real links and two image sizes per row', async () => {
  const md = await readFile('../README.md', 'utf8')
  const rows = md
    .split('<p align="center">')
    .find((row) => row.includes('card-docqa'))
    .split('</p>')[0]
    .split('<br>')
  assert.equal(rows.length, 3)
  for (const row of rows) {
    const cards = [
      ...row.matchAll(
        /<a href="(https:\/\/[^"]+)"><picture><source media="\(max-width: 600px\)" srcset="\.\/assets\/card-([\w-]+)-mobile.png"><img src="\.\/assets\/card-\2.png" width="(\d+)%" alt="[^"]+">/g,
      ),
    ]
    assert.equal(cards.length, 2)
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
